
- 2026-09-29 (buji): 怪到底不再自爆扣25%血：到最后一格就停住，每回合撞小人一次（4%最大血 ×(1+5%×(等级-1))，蓝怪×1.3、超级怪×1.6；补血怪/问号怪不撞），输只看血量归零。绿怪平时不攻击。小英雄换成戴头盔端机枪的小兵。
- 2026-09-29 (buji): 每行至少空2格、怪群留一条会漂移的贯通通道；球每连撞10下弹「连弹×N」。
- 2026-09-29: 连击破纪录回血 (buji): a volley whose combo beats this run's best and reaches 10 heals maxHp × min(35%, 4% + 0.4%×combo) when the volley lands; "新纪录!" pops the moment it breaks, a banner shows the new record, the old one and the heal. Hero card 1.45× and thicker gun, bigger monster HP numbers, after the blind review (6.5/10 vs the reference).
- 2026-09-29 (buji 接受建议): 20 关 × 30 波上线。每关一行数据在 scripts/lib/data/levels.yml（绿怪首波血 350→1500、每波加 300→1600、第 10 波后每波 ×1.00→1.05；蓝怪 8%→35%；超级怪从第 14 波→第 3 波出现、概率 ×0.5→1.6；撞击 ×0.6→1.6、光球 ×0.6→1.4）。第 30 波之后不再出新行，清空棋盘即通关；血量归零仍是失败。星级：通关 1★，血量≥50% 2★，≥80% 且没复活 3★。分数 = 伤害/100 + 击杀×50 + 最高连击×100 + 波数×200 + 通关 5000 + 剩余血量%×20 − 复活×2000。通关解锁下一关，进度（unlocked/stars/bestScore）存在 player.state。排行榜：SQL 表 best（每人每关只留最好成绩），本关前 10 + 我的名次，总星榜。选关用顶栏「第N关」按钮，🏆 打开排行榜，不做开局菜单页：进游戏直接开打最高解锁关。新怪物种类（盾、分裂、冲锋、石块）和 Boss 仍在 docs/levels-design.md 的后续步骤里，没做。

- 2026-09-29: 通关规则确认：第30波后必须清场才算通关（buji先说"扛住就算"，随即改回"需要清场"）。
- 2026-09-29: 难度按关卡重调（buji："要"）。离线模拟（机器人瞄最下排、随机选卡、不复活，每关30局）：L7 87%、L10 57%、L12 40%、L15 30%、L20 10%。L9起参数改为平滑公式：hp0 772→1014、每波+785→950、复利1.0197→1.0274、超级怪系数0.98→1.29。
- 2026-09-29: 开发房间选关改动尚未实现可直接开锁关卡：`S.devOpen` 让选择页显示全部关卡并放开 `startLevel` 的关卡校验，但 `newRun()` 仍把 `S.level` 限制到 `S.unlocked`，因此锁定关卡会被夹回已解锁范围（`scripts/game.js`, read row 7833）；Savi 曾误告 Buji 已可直接选关（row 7811），此改动需修复后验证。试玩为离线启发式模拟、非真人：L1–L10 每关12局均通关，L9平均结束约80%血、L10约88%；另一个12局样本L15 9/12、L20 5/12。该样本L15失败波数30、33、30；L20为24、22、33、31、33、31、27，L20仅4/7失败在30波后，不能概括为多数死在清场阶段（rows 7784–7798）。Savi提议调陡L4–10并加“最后冲刺”提示、清场时残怪只下移不撞人，尚未获Buji批准（row 7811）。
- 2026-09-29 (buji："可以调难度，如果想降低难度，可以考虑增加补血怪和问号怪；但无需调整清场中的残怪的行为"): 4–10 关怪物血量 ×1.15→×1.42，第 8 关起每关加补血怪/问号怪出现率（levels.yml 的 heal/myst，L20 补血怪 ×1.8、问号怪 ×1.6）。第 30 波后残怪行为不变。模拟试玩（会选卡、会打补血怪/问号怪、不复活，每关 20 局）：L1–6 100%，L7–8 90%，L9–10 70%，L11–13 65%，L15 55%，L16 45%，L18 40%，L19–20 30–35%。
- 2026-09-30 buji: 强壮 was +5% max HP every 5th round (and silently blocked by the 强身健体 cap) → now +1% every round, its own +50% cap, "上限+N" pop each time. 毒液弹 3% → 5% of max HP per stack per round (weakest card in the card audit: +15% dmg vs none).
- 2026-09-30 buji: card audit. special-ball kinds now one shared roll (old in-order rolls starved later kinds). 死亡火箭 3x·lvl (9x at L3, chain-clears) → 3/5/7x. 强身健体 +30% of current max (compounding, 3.7x at L5) → +30% of starting HP per pick (2.5x at L5).
- 2026-09-30 buji: 强壮 max 1 → 3 levels: +1/2/3% max HP per round, +50% total cap.

## BOSS (2026-09-30, buji: "要" to Savi's boss proposal)
- Waves 10 / 20 / 30 bring one 2x2 boss (one at a time) on the back rows; HP = bossHpMult (5) x a green's HP that wave; top HUD bar + "BOSS 来袭" banner.
- From the round after it lands, one move a round, cycling: 召唤小弟 (2 greens beside it) -> 光球雨 (3 orbs at the hero) -> 全员护盾 (neighbours within 2.2 m +25% max HP; alone, itself +12.5%).
- Steps down like any monster, rams at 2.5x on the bottom row. Kill: 300 coins, one bonus skill pick, slow-mo + fireworks. Wave-30 clear still needs the board empty, boss included.
- Tuning: scripts/lib/data/tuning.yml boss*; sim bot: mult 12/8 walled L5, 5 keeps L1-5 winnable.
- 2026-09-30 buji: "可以通过增加补血怪降低难度" -> while a boss lives, 补血怪 chance x2.5 (bossHealMult) and up to 2 may stand (bossHealMax). Sim bot, 8 seeds: L5 7->8/8, L10 0->6/8 (no-boss 3/8), L15 0->1/8 (no-boss 2/8).

- 2026-09-30: 触屏瞄准改为弹弓式（buji 同意「要」）：手指按任意处往下拉，子弹朝反方向飞，瞄准点=英雄屏幕位置+拉动向量×3；拉回原处松手取消。鼠标仍是拖到目标。触屏上按钮≥44px。
- 2026-09-30 buji /debug「手机上射击方向、枪口、点击位置不一致」: 枪口角度改为按真实相机投影求解（旧的 sin70° 近似在倾斜的人物卡上偏差最多 12°）；弹弓瞄准点改由游戏从枪的握把屏幕位置反向计算（旧的从英雄血条中心算，偏移导致方向偏）。
- 2026-09-30 buji「更有问题了，点击时经常不出现瞄准辅助线」: 弹弓式触屏瞄准撤掉（要先往下拉 14px 才出线，往目标方向拖永远不出线）。触屏改成和鼠标一样：手指按住的位置就是目标，一碰就出线，松手发射；系统打断触摸不开火。枪口按真实投影求解的修正保留。

- 2026-09-30 (buji): 中英双语。玩家手动选的语言存在 player.state.lang；没选时按浏览器/设备语言（zh* → 中文，其他 → English）自动切换。切换入口：左上 ?旁的「EN/中」按钮，以及帮助面板顶部的语言行。字典在 scripts/lib/i18n.js（关卡名、技能卡、3D 飘字）。
- 2026-09-30 buji「选中文提示英文、选英文提示中文；帮助页不要再加一对按钮」: 旧按钮显示的是要切换到的语言（中文时显示EN），读起来像反的。改成顶栏「中｜EN」双格开关，亮蓝的那格=当前语言，点一下切换；帮助页的语言行删除，帮助内容跟随当前语言。
