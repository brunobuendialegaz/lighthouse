import Svg, { Circle, Path } from 'react-native-svg';

export type IconKind = 'ask' | 'fail' | 'done' | 'run' | 'seen';

interface Props {
  kind: IconKind;
  color: string;
  size?: number;
}

export function Icon({ kind, color, size = 21 }: Props) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2.3}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {kind === 'ask' && (
        <>
          <Path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
          <Path d="M12 17h.01" />
          <Circle cx={12} cy={12} r={10} />
        </>
      )}
      {kind === 'fail' && (
        <>
          <Path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
          <Path d="M12 9v4" />
          <Path d="M12 17h.01" />
        </>
      )}
      {kind === 'done' && <Path d="M20 6 9 17l-5-5" />}
      {kind === 'run' && <Path d="M21 12a9 9 0 1 1-6.219-8.56" />}
      {kind === 'seen' && (
        <>
          <Path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
          <Circle cx={12} cy={12} r={3} />
        </>
      )}
    </Svg>
  );
}
