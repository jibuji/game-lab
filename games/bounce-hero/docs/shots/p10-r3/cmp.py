import json, sys
b = json.load(open('docs/shots/p10-r3/baseline-r2.json', encoding='utf-8'))
d = json.load(open(sys.argv[1], encoding='utf-8'))
for k in ['lrCorr', 'smDb', 'smMagDb', 'bandRms', 'perSecSpanDb', 'barSelfSimOff',
          'barSelfSimLastFirst', 'centroidHz', 'acfR_at_beat_1000ms', 'acfR_at_half_500ms',
          'onsetCount', 'seamVsMean', 'peakDb', 'rmsDb', 'crestDb']:
    print('%-22s R2=%s' % (k, b.get(k)))
    print('%-22s R3=%s' % ('', d.get(k)))
print('online =', d['bandOnlinePct'])
print('perSec =', d['perSecDb'])
