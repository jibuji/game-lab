// Tank effects and sounds: one table every tank script reads (scripts/tank.js, scripts/tank-shell.js).
export const SFX = {
  engine: "assets/audio/sfx-heavy-tank-diesel-engine-running-with-steel-track-clatter-loop.mp3",
  cannon: "assets/audio/sfx-tank-cannon-fire-deep-boom-with-metallic-ring.mp3",
  hitTank: "assets/audio/sfx-tank-shell-explosion-hitting-steel-armor-clang.mp3",
  hitGround: "assets/audio/sfx-tank-shell-explosion-in-dirt-thud.mp3",
  turbo: "assets/audio/sfx-turbo-boost-whoosh-with-engine-roar.mp3",
  shield: "assets/audio/sfx-shell-ricochet-off-energy-shield-ping.mp3",
  land: "assets/audio/sfx-heavy-steel-tank-landing-thump-on-dirt-with-suspension-clank.mp3",
  hitMe: "assets/audio/sfx-shell-slamming-into-your-tank-armor-close-heavy-boom-with-metal-ring.mp3", // the victim's own ear, not spatial
};
const SMOKE = (rate, a) => `pop smoke rate=${rate} on=point() life=.8..1.5 v=up(1..1.7)+sdir()*.3 size=.14..0.26 acc=buoy(.4)+curl(.4)*.6+drag(1.2) sz=$size*(.6>2.6) col=<.2,.19,.18>><.3,.29,.28> a=0>${a}:.1>.6:.2>0 rot=spin(.2) r=sprite(smoke-puff,alpha)`;
export const FX = {
  exhaustIdle: `fx\n${SMOKE("?mobile:4|7", ".35")}`,
  exhaustDrive: `fx\n${SMOKE("?mobile:9|16", ".45")}`,
  exhaustTurbo: `fx
${SMOKE("?mobile:10|18", ".5")}
pop flame local rate=?mobile:40|70 on=point() life=.07..0.15 v=<0,.25,1>*(5..8)+sdir()*.4 size=.28..0.46 sz=$size*(1>.35) col=hdr(5,2.6,.8)>hdr(2.2,.6,.12) a=1>0 rot=spin(.5) r=sprite(flame-wisp,add)
pop glow n=1 local at=point() glo=fire() r=light(<1,.5,.2>,$glo*8+4,6)`,
  dust: `fx
pop dust rate=?mobile:12|24 on=box(1.5,.05,.3) life=.7..1.3 v=up(.6..1.4)+sdir()*.7 size=.3..0.55 acc=buoy(.25)+drag(1.4) sz=$size*(.6>2.3) col=<.62,.56,.45> a=0>.32:.25>.7:.15>0 rot=spin(.2) r=sprite(smoke-puff,alpha)
pop grit rate=?mobile:6|12 on=box(1.5,.05,.2) life=.3..0.6 v=up(1.5..3)+sdir()*1 size=.04..0.07 spin=-8..8 acc=grav() col=<.35,.3,.24> a=1 sz=$size rot=$age*$spin floor=die r=sprite(grain,alpha)`,
  muzzle: `fx
pop flash burst=1 life=.08 size=1.5 sz=$size*(1>1.7) col=hdr(7,4.5,1.6) a=1>0 r=sprite(soft-disc,add)
pop fire burst=10..14 life=.08..0.18 v=<%dir|0,0,-1>*(8..16)+sdir()*1.6 size=.35..0.6 sz=$size*(1>.3) col=hdr(5,2.6,.7)>hdr(1.6,.4,.08) a=1>0 rot=spin(.5) r=sprite(flame-wisp,add)
pop smoke burst=12..16 life=.9..1.8 v=<%dir|0,0,-1>*(2..5)+sdir()*1.1 size=.4..0.7 acc=buoy(.3)+drag(2) sz=$size*(.6>2.8) col=<.55,.53,.5> a=0>.5:.1>.6:.2>0 rot=spin(.3) r=sprite(smoke-puff,alpha)
pop dust burst=14..20 life=.5..1 v=<%dir|0,0,-1>*(3..7)+sdir()*3.4+up(.4..1.6) size=.28..0.6 acc=buoy(.2)+drag(2.2) sz=$size*(.5>1.8) col=<.6,.55,.45> a=0>.3:.35>.7:.12>0 rot=spin(.35) r=sprite(smoke-puff,alpha)
pop grit burst=8..12 life=.3..0.6 v=<%dir|0,0,-1>*(6..12)+sdir()*3 size=.04..0.08 acc=grav()*.6 col=<.42,.36,.28> a=1 sz=$size floor=die r=sprite(grain,alpha)
pop light burst=1 life=.1 r=light(<1,.6,.25>,40,12)`,
  // the road under the muzzle, not the muzzle itself: a big gun throws the ground up in front of it, and
  // this is the dust that says the shot had WEIGHT rather than merely appeared
  muzzleBlast: `fx
pop dust burst=18..26 life=.7..1.4 on=box(1.1,.1,1.1) v=<%dir|0,0,-1>*(5..11)+sdir()*4+up(.6..2.2) size=.4..0.9 acc=buoy(.25)+drag(1.8) sz=$size*(.5>2.4) col=<.62,.56,.45> a=0>.28:.4>.7:.14>0 rot=spin(.3) r=sprite(smoke-puff,alpha)
pop clods burst=10..16 life=.5..1 v=<%dir|0,0,-1>*(7..14)+sdir()*4+up(2..5) size=.05..1 spin=-9..9 acc=grav() col=<.38,.31,.22> a=1 sz=$size rot=$age*$spin floor=bounce(.3) r=sprite(chip,alpha)`,
  shellTrail: `fx
pop core n=1 local at=point() size=.55 sz=$size*flick(14,.2) col=hdr(6,3.6,1.2) a=1 r=sprite(soft-disc,add)
pop trail rate=?mobile:40|70 on=point() life=.25..0.45 v=sdir()*.2 size=.12..0.2 acc=drag(2) sz=$size*(1>2.4) col=<.85,.8,.74> a=.55>0 r=sprite(smoke-puff,alpha)`,
  hitTank: `fx
pop flash burst=1 life=.12 size=2.4 sz=$size*(1>1.5) col=hdr(6,3.6,1.2) a=1>0 r=sprite(soft-disc,add)
pop sparks burst=26..36 life=.25..0.55 v=sdir()*(6..13)+up(2) size=.03..0.05 acc=grav()*.8+drag(.8) sz=$size col=hdr(6,3.2,1)>hdr(2,.6,.1) a=1>0 r=sprite(ember,add,velocity,.025)
pop fire burst=8..12 life=.2..0.4 v=sdir()*(2..4) size=.6..1 acc=buoy(1)+drag(2) sz=$size*(.6>1.4) col=hdr(4,2,.5)>hdr(1.2,.3,.05) a=1>0 rot=spin(.4) r=sprite(flame-wisp,add)
pop smoke burst=10..14 life=1.2..2.2 v=sdir()*(1..2.5)+up(1.2) size=.6..1 acc=buoy(.5)+curl(.3)+drag(1.2) sz=$size*(.6>2.6) col=<.12,.11,.1> a=0>.6:.1>.6:.3>0 rot=spin(.2) r=sprite(smoke-puff,alpha)
pop chips burst=8..12 life=.6..1 v=sdir()*(4..7)+up(3) size=.07..0.12 spin=-9..9 acc=grav() col=<.25,.25,.27> a=1 sz=$size rot=$age*$spin floor=bounce(.3) r=sprite(chip,alpha)
pop light burst=1 life=.25 r=light(<1,.55,.2>,60,14)`,
  hitBlast: `fx
pop ball burst=10..14 on=sphere(.5) life=.3..0.55 v=sdir()*(2..4)+up(2.5) size=1..1.6 acc=buoy(1.4)+drag(2.2) sz=$size*(.5>1.6) col=hdr(6,3,.8)>.4:hdr(2.4,.7,.12)>hdr(.5,.12,.03) a=1>.6:.9>0 rot=spin(.5) r=sprite(flame-wisp,add)
pop smoke on=@ball?.8 inh=p;v:$v*.3 life=1.4..2.4 size=.8..1.3 acc=buoy(.8)+curl(.3)+drag(1) sz=$size*(.7>2.8) col=<.13,.12,.11> a=0>.65:.1>.6:.3>0 rot=spin(.2) r=sprite(smoke-puff,alpha)
pop debris burst=10..16 life=.6..1.1 v=sdir()*(5..9)+up(4) size=.08..0.14 spin=-10..10 acc=grav() col=<.22,.22,.24> a=1 sz=$size rot=$age*$spin floor=bounce(.3) r=sprite(chip,alpha)
pop light burst=1 life=.3 r=light(<1,.5,.18>,80,18)`,
  hitGround: `fx
pop flash burst=1 life=.1 size=2 sz=$size*(1>1.5) col=hdr(5,3,1) a=1>0 r=sprite(soft-disc,add)
pop clods burst=14..22 life=.6..1.1 v=<%normal|0,1,0>*(4..8)+sdir()*(1.5..3) size=.08..0.16 spin=-9..9 acc=grav() col=<.36,.29,.2> a=1 sz=$size rot=$age*$spin floor=stick r=sprite(chip,alpha)
pop dust burst=10..14 life=1..1.8 v=<%normal|0,1,0>*(1..2.5)+sdir()*1.2 size=.5..0.9 acc=buoy(.3)+drag(1.4) sz=$size*(.6>2.5) col=<.55,.48,.38> a=0>.5:.15>.6:.25>0 rot=spin(.2) r=sprite(smoke-puff,alpha)
pop sparks burst=8..12 life=.2..0.4 v=sdir()*(4..8)+up(2) size=.03..0.05 acc=grav() col=hdr(5,2.8,.8) a=1>0 r=sprite(ember,add,velocity,.02)
pop light burst=1 life=.18 r=light(<1,.55,.2>,35,10)`,
  land: `fx
pop dust burst=10..14 on=box(1.6,.05,2.2) life=.6..1.1 v=up(.8..1.8)+sdir()*1.8 size=.45..0.8 acc=buoy(.2)+drag(1.8) sz=$size*(.6>2.2) col=<.6,.54,.43> a=0>.4:.2>.7:.2>0 rot=spin(.2) r=sprite(smoke-puff,alpha)
pop clods burst=6..9 on=box(1.6,.05,2.2) life=.4..0.7 v=up(2..4)+sdir()*1.5 size=.06..0.11 spin=-8..8 acc=grav() col=<.34,.28,.2> a=1 sz=$size rot=$age*$spin floor=die r=sprite(chip,alpha)`,
  fizzle: `fx
pop puff burst=6..9 life=.5..0.9 v=sdir()*(1..2) size=.3..0.5 acc=drag(2) sz=$size*(.6>2) col=<.7,.68,.64> a=0>.4:.2>0 r=sprite(smoke-puff,alpha)`,
  stunSmoke: `fx
pop smoke rate=?mobile:16|28 win=0;1.1 on=sphere(.7) life=1..1.8 v=up(1.5..2.5)+sdir()*.4 size=.4..0.7 acc=buoy(.5)+curl(.4)+drag(1) sz=$size*(.6>2.5) col=<.1,.09,.09> a=0>.55:.1>.6:.25>0 rot=spin(.2) r=sprite(smoke-puff,alpha)
pop sparks rate=?mobile:20|40 win=0;0.8 on=sphere(.8) life=.2..0.45 v=sdir()*(3..7)+up(2) size=.02..0.04 acc=grav() col=hdr(6,3,1) a=1>0 r=sprite(ember,add,velocity,.02)`,
  shieldPing: `fx
pop ring burst=1 life=.3 size=4 sz=$size*(.6>1.3) col=hdr(.8,2.2,5) a=.8>0 r=sprite(soft-disc,add)
pop sparks burst=18..24 life=.2..0.4 v=sdir()*(5..9) size=.03..0.05 acc=drag(1) col=hdr(1.2,3,6) a=1>0 r=sprite(ember,add,velocity,.02)`,
};
