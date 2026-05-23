interface ManusaFabricLogoProps {
  color?: string;
  height?: number;
  className?: string;
}

export default function ManusaFabricLogo({ color = '#ffffff', height = 32, className }: ManusaFabricLogoProps) {
  const vw = 300;
  const vh = 40;
  const cy = vh / 2;
  const font = "'Manrope','Inter','Helvetica Neue',Arial,sans-serif";

  return (
    <svg
      className={className}
      viewBox={`0 0 ${vw} ${vh}`}
      height={height}
      width={(vw / vh) * height}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Manusa Fabric"
    >
      <text
        x={vw / 2}
        y={cy}
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily={font}
        fontSize={24}
        fill={color}
        letterSpacing="-0.3"
      >
        <tspan fontWeight="800">Manusa</tspan>
        <tspan fontWeight="400"> Fabric</tspan>
      </text>
    </svg>
  );
}
