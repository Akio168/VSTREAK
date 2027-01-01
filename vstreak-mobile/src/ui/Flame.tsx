import { useId } from 'react';
import type { ColorValue } from 'react-native';
import Svg, { ClipPath, Defs, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/ui/theme';

const OUTER =
  'M12 1.5c.4 3.6 2.8 5.3 4.6 7.6 1.5 1.9 2.7 3.9 2.7 6.4 0 4.2-3.2 7-7.3 7s-7.3-2.8-7.3-7c0-2.3.9-4.2 2.4-5.7.2 1.5.9 2.6 2.1 3.1C8.7 8.8 10 4.8 12 1.5z';
const CORE = 'M12.2 12.8c.3 1.7 2.9 2.8 2.9 5.4 0 1.8-1.4 3-3.1 3s-3.1-1.2-3.1-3c0-2.4 2.7-3.2 3.3-5.4z';
// The drawing runs from 1.5 to 22.5 of its 24 units.
const BOTTOM = 22.5;
const HEIGHT = 21;

type Props = {
  /** `lit` is solid with an inner flame. A share from 0 to 1 is an outline filled that far from the bottom. */
  fill: 'lit' | number;
  size: number;
  /** In place of the streak colour. */
  color?: ColorValue;
  /** The colour behind, which draws the inner flame of a large lit one. */
  core?: ColorValue;
};

/** The day streak's flame. Decorative: the text around it says the same. */
export function Flame({ fill, size, color, core }: Props) {
  const { colors } = useTheme();
  const clip = `flame${useId().replace(/\W/g, '')}`;
  const hot = color ?? colors.streak;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID={fill === 'lit' ? 'flame-lit' : 'flame-unlit'}>
      {fill === 'lit' ? (
        <>
          <Path d={OUTER} fill={hot} />
          {core ? <Path d={CORE} fill={core} /> : null}
        </>
      ) : (
        <>
          {fill > 0 ? (
            <>
              <Defs>
                <ClipPath id={clip}>
                  <Rect x={0} y={BOTTOM - HEIGHT * Math.min(fill, 1)} width={24} height={24} />
                </ClipPath>
              </Defs>
              <Path testID="flame-fill" d={OUTER} fill={hot} clipPath={`url(#${clip})`} />
            </>
          ) : null}
          <Path d={OUTER} fill="none" stroke={colors.textMuted} strokeWidth={1.4} strokeLinejoin="round" />
        </>
      )}
    </Svg>
  );
}
