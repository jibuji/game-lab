interface Task {
  time: number;
  seq: number;
  fn: (() => void) | null;
}

/**
 * Sorted task list (original `Oj`, bundle 75425). Insertion-sorted with a
 * stable seq counter so equal times run in schedule order.
 */
export class Scheduler {
  tasks: Task[] = [];
  seq = 0;

  at(time: number, fn: () => void): Task {
    const task: Task = { time, seq: this.seq++, fn };
    const tasks = this.tasks;
    let i = tasks.length;
    for (tasks.push(task); i > 0 && tasks[i - 1].time > time; i--) tasks[i] = tasks[i - 1];
    tasks[i] = task;
    return task;
  }
  cancel(task: Task | null | undefined): void {
    if (task) task.fn = null;
  }
  run(time: number): void {
    const tasks = this.tasks;
    while (tasks.length > 0 && tasks[0].time <= time + 1e-9) {
      const task = tasks.shift()!;
      const fn = task.fn;
      if (fn) {
        task.fn = null;
        fn();
      }
    }
  }
  get pending(): number {
    return this.tasks.length;
  }
}
