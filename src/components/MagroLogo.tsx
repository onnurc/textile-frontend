interface ManusaLogoProps {
  color?: string;
  height?: number;
  className?: string;
}

/**
 * MANUSA logo — letter R inside a circle
 * Viewbox: 220 x 36
 */
export default function ManusaLogo({ color = '#ffffff', height = 32, className }: ManusaLogoProps) {
  const vw = 220;
  const vh = 36;
  const cy = vh / 2;
  const fontSize = 22;
  const fw = '300';
  const font = "'Inter','Helvetica Neue',Arial,sans-serif";

  // Letter x positions (manually measured, evenly spaced)
  const xs = { M: 0, A: 38, G: 76, R: 122, O: 168 };
  const rCx = xs.R + 11; // dairenin merkezi (harf x + yarı genişlik)
  const rR  = 14;        // daire yarıçapı

  return (
    <svg
      className={className}
      viewBox={`0 0 ${vw} ${vh}`}
      height={height}
      width={(vw / vh) * height}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="MANUSA"
    >
      <text x={xs.M} y={cy} dominantBaseline="central" fontFamily={font} fontSize={fontSize} fontWeight={fw} fill={color}>M</text>
      <text x={xs.A} y={cy} dominantBaseline="central" fontFamily={font} fontSize={fontSize} fontWeight={fw} fill={color}>A</text>
      <text x={xs.G} y={cy} dominantBaseline="central" fontFamily={font} fontSize={fontSize} fontWeight={fw} fill={color}>G</text>

      {/* R circle */}
      <circle cx={rCx} cy={cy} r={rR} stroke={color} strokeWidth="1" fill="none" />
      <text x={rCx} y={cy} textAnchor="middle" dominantBaseline="central" fontFamily={font} fontSize={16} fontWeight={fw} fill={color}>R</text>

      <text x={xs.O} y={cy} dominantBaseline="central" fontFamily={font} fontSize={fontSize} fontWeight={fw} fill={color}>O</text>
    </svg>
  );
}
