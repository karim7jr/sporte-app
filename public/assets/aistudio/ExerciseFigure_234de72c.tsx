import { useEffect, useState } from 'react';

type P = [number, number];
type Limb = [P, P] | null;
type Frame = [P, P, P, Limb, Limb, Limb, Limb];
type Figure = { view: string; wall: number | null; frames: Frame[] };

// Simplified illustrations: two or more key positions per exercise
const FIGURES: Record<string, Figure> = JSON.parse(
  '{"home_reverse_lunge":{"view":"side","wall":null,"frames":[[[100,28],[100,45],[100,88],[[102,68],[104,90]],null,[[101,119],[101,150]],null],[[100,48],[100,65],[100,108],[[102,88],[104,108]],null,[[130,113],[130,150]],[[88,140],[58,146]]]]},"home_pike_pushup":{"view":"side","wall":null,"frames":[[[134,114],[122,100],[90,62],[[132,124],[142,150]],null,[[72,106],[52,150]],null],[[146,136],[130,122],[92,76],[[118,140],[142,150]],null,[[72,112],[52,150]],null]]},"home_burpees":{"view":"side","wall":null,"frames":[[[100,28],[100,45],[100,88],[[102,68],[104,90]],null,[[101,119],[101,150]],null],[[128,78],[116,92],[80,112],[[124,120],[130,150]],null,[[112,124],[90,150]],null],[[158,92],[142,100],[100,115],[[143,125],[144,150]],null,[[72,130],[42,148]],null],[[100,16],[100,32],[100,74],[[103,14],[105,-6]],null,[[101,104],[101,134]],null]]},"rehab_bird_dog":{"view":"side","wall":null,"frames":[[[147,95],[130,100],[86,100],[[130,125],[130,150]],[[130,125],[130,150]],[[86,145],[55,148]],[[86,145],[55,148]]],[[147,95],[130,100],[86,100],[[154,100],[178,99]],[[130,125],[130,150]],[[54,101],[22,102]],[[86,145],[55,148]]]]},"rehab_wall_sit":{"view":"side","wall":68,"frames":[[[76,51],[76,68],[76,112],[[82,90],[96,108]],null,[[112,114],[112,150]],null]]},"rehab_wall_pushup":{"view":"side","wall":162,"frames":[[[122,42],[117,57],[96,96],[[138,64],[160,60]],null,[[83,123],[70,150]],null],[[141,50],[133,65],[104,100],[[132,88],[160,62]],null,[[88,125],[70,150]],null]]},"rehab_step_march":{"view":"side","wall":null,"frames":[[[100,28],[100,45],[100,88],[[88,66],[88,88]],[[116,64],[132,56]],[[130,94],[128,126]],[[101,119],[101,150]]],[[100,28],[100,45],[100,88],[[116,64],[132,56]],[[88,66],[88,88]],[[101,119],[101,150]],[[130,94],[128,126]]]]},"seated_forward_fold":{"view":"side","wall":null,"frames":[[[68,80],[68,97],[70,141],[[82,118],[98,134]],null,[[102,143],[134,143]],null],[[124,110],[108,117],[70,141],[[122,134],[138,138]],null,[[102,143],[134,143]],null]]},"home_jumping_jacks":{"view":"front","wall":null,"frames":[[[100,28],[100,45],[100,88],[[86,68],[82,90]],[[114,68],[118,90]],[[94,119],[94,150]],[[106,119],[106,150]]],[[100,28],[100,45],[100,88],[[72,32],[90,8]],[[128,32],[110,8]],[[80,118],[66,148]],[[120,118],[134,148]]]]},"home_sumo_squat":{"view":"front","wall":null,"frames":[[[100,28],[100,45],[100,88],[[86,68],[98,76]],[[114,68],[102,76]],[[82,120],[70,150]],[[118,120],[130,150]]],[[100,48],[100,65],[100,108],[[86,86],[98,94]],[[114,86],[102,94]],[[64,112],[70,150]],[[136,112],[130,150]]]]},"rehab_wall_angel":{"view":"front","wall":null,"frames":[[[100,28],[100,45],[100,88],[[72,60],[66,34]],[[128,60],[134,34]],[[94,119],[94,150]],[[106,119],[106,150]]],[[100,28],[100,45],[100,88],[[76,28],[70,2]],[[124,28],[130,2]],[[94,119],[94,150]],[[106,119],[106,150]]]]},"home_prone_ytw":{"view":"top","wall":null,"frames":[[[100,28],[100,45],[100,88],[[80,24],[64,6]],[[120,24],[136,6]],[[94,119],[94,150]],[[106,119],[106,150]]],[[100,28],[100,45],[100,88],[[74,45],[50,45]],[[126,45],[150,45]],[[94,119],[94,150]],[[106,119],[106,150]]],[[100,28],[100,45],[100,88],[[76,62],[70,40]],[[124,62],[130,40]],[[94,119],[94,150]],[[106,119],[106,150]]]]}}'
);

export const hasExerciseFigure = (id: string) => id in FIGURES;

export function ExerciseFigure({ exerciseId, label }: { exerciseId: string; label: string }) {
  const figure = FIGURES[exerciseId];
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const count = figure?.frames.length ?? 0;

  useEffect(() => {
    setIndex(0);
  }, [exerciseId]);

  useEffect(() => {
    if (!playing || count < 2) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % count), 1100);
    return () => window.clearInterval(timer);
  }, [playing, count]);

  if (!figure) return null;
  const [head, shoulder, hip, armA, armB, legA, legB] = figure.frames[index % count];
  const line = (points: P[], width: number, color: string) => (
    <polyline points={points.join(' ')} fill="none" stroke={color} strokeWidth={width}
      strokeLinecap="round" strokeLinejoin="round" />
  );
  const far = figure.view === 'side' ? '#9a6a4f' : '#c98e6b';
  const skin = '#c98e6b';

  return (
    <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={label} className="block w-full">
      <svg viewBox="0 -18 200 178" className="w-full max-h-80 rounded-xl" style={{ background: '#eef2f3' }}>
        {figure.view !== 'top' && <path d="M10 156H190" stroke="#8a979c" strokeWidth={3} />}
        {figure.wall && <path d={`M${figure.wall} -10V156`} stroke="#8a979c" strokeWidth={5} />}
        {armB && line([shoulder, ...armB], 9, far)}
        {legB && line([hip, ...legB], 13, '#33474f')}
        {line([hip, shoulder], 22, '#0f766e')}
        {legA && line([hip, ...legA], 13, '#263840')}
        {armA && line([shoulder, ...armA], 9, skin)}
        <circle cx={head[0]} cy={head[1]} r={12} fill={skin} />
      </svg>
    </button>
  );
}
