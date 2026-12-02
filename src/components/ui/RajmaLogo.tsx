import React from 'react';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';

interface RajmaLogoProps {
  size?: number;
  showBackground?: boolean;
}

/**
 * Rajma Chawal mark: a warm graphite bowl of kidney beans and rice on cream.
 * Drawn as vector art so it stays crisp at every size and never relies on an emoji.
 */
export function RajmaLogo({ size = 40, showBackground = true }: RajmaLogoProps): React.ReactElement {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <LinearGradient id="bowl" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#33352F" />
          <Stop offset="0.55" stopColor="#242621" />
          <Stop offset="1" stopColor="#171915" />
        </LinearGradient>
        <LinearGradient id="bean" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#B04B4B" />
          <Stop offset="1" stopColor="#7E2F38" />
        </LinearGradient>
        <LinearGradient id="rice" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFEF9" />
          <Stop offset="1" stopColor="#F1E8D7" />
        </LinearGradient>
      </Defs>

      {showBackground ? (
        <>
          <Rect x="0" y="0" width="100" height="100" rx="26" fill="#F6F1E7" />
          <Rect
            x="1.25"
            y="1.25"
            width="97.5"
            height="97.5"
            rx="25"
            fill="none"
            stroke="#E5DCCB"
            strokeWidth="1.5"
          />
        </>
      ) : null}

      {/* steam */}
      <G stroke="#B8AE9D" strokeLinecap="round" fill="none">
        <Path d="M36 33 C31 27 38 23 34 16" strokeWidth="2.6" strokeOpacity="0.55" />
        <Path d="M51 30 C47 24 54 20 50 13" strokeWidth="2.6" strokeOpacity="0.4" />
        <Path d="M66 34 C62 28 69 24 65 18" strokeWidth="2.6" strokeOpacity="0.5" />
      </G>

      {/* bowl body */}
      <Path
        d="M15.5 55.5 C16.6 76.2 29.4 88.2 50 88.2 C70.6 88.2 83.4 76.2 84.5 55.5 Z"
        fill="url(#bowl)"
      />
      <Path
        d="M22 63 C25.6 76 35.4 82.8 48 84"
        stroke="#4A4C45"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
        opacity="0.6"
      />
      <Ellipse cx="50" cy="88" rx="14" ry="3.4" fill="#11130F" opacity="0.35" />

      {/* rice mound */}
      <Ellipse cx="50" cy="52.5" rx="30" ry="10.5" fill="url(#rice)" />
      <Ellipse cx="50" cy="51.5" rx="27" ry="8.2" fill="#FFFDF6" />

      {/* rice grains */}
      <G fill="#FFFFFF" stroke="#E8DDCA" strokeWidth="0.55">
        <Ellipse cx="34" cy="50" rx="4.6" ry="1.9" transform="rotate(-18 34 50)" />
        <Ellipse cx="43" cy="54" rx="4.4" ry="1.8" transform="rotate(12 43 54)" />
        <Ellipse cx="55" cy="49" rx="4.8" ry="1.9" transform="rotate(-8 55 49)" />
        <Ellipse cx="66" cy="53" rx="4.3" ry="1.8" transform="rotate(20 66 53)" />
        <Ellipse cx="49" cy="56" rx="4" ry="1.6" transform="rotate(6 49 56)" />
      </G>

      {/* rajma beans */}
      <G>
        <G transform="rotate(-22 36 44)">
          <Path
            d="M30 44 C30 38.5 34.5 35.5 40 37.2 C45 38.8 45.8 44.2 42.2 47.3 C38.8 50.2 33.6 49.8 31.4 47.2 C30.4 46 30 45.2 30 44 Z"
            fill="url(#bean)"
          />
          <Path d="M33 41.2 C34.6 39.6 37.4 39 39.4 39.8" stroke="#D98A82" strokeWidth="1.4" strokeLinecap="round" fill="none" opacity="0.8" />
        </G>
        <G transform="rotate(18 61 43)">
          <Path
            d="M55 43 C55 37.5 59.5 34.5 65 36.2 C70 37.8 70.8 43.2 67.2 46.3 C63.8 49.2 58.6 48.8 56.4 46.2 C55.4 45 55 44.2 55 43 Z"
            fill="url(#bean)"
          />
          <Path d="M58 40.2 C59.6 38.6 62.4 38 64.4 38.8" stroke="#D98A82" strokeWidth="1.4" strokeLinecap="round" fill="none" opacity="0.8" />
        </G>
        <G transform="rotate(-6 50 49)">
          <Path
            d="M43 49 C43 43.8 47.2 41 52.3 42.6 C57 44.1 57.8 49.1 54.4 52 C51.2 54.7 46.4 54.3 44.3 51.9 C43.4 50.8 43 50 43 49 Z"
            fill="url(#bean)"
          />
          <Path d="M45.8 46.4 C47.3 44.9 49.9 44.3 51.8 45.1" stroke="#D98A82" strokeWidth="1.3" strokeLinecap="round" fill="none" opacity="0.75" />
        </G>
      </G>

      {/* coriander garnish */}
      <G fill="#6FAF7E">
        <Ellipse cx="63.2" cy="46.4" rx="2.2" ry="1.5" transform="rotate(28 63.2 46.4)" />
        <Ellipse cx="66.2" cy="47.8" rx="1.9" ry="1.3" transform="rotate(-24 66.2 47.8)" />
        <Ellipse cx="33.4" cy="46.2" rx="1.8" ry="1.2" transform="rotate(18 33.4 46.2)" />
      </G>

      {/* ember front lip, over the lower edge of the rice */}
      <Path
        d="M15.5 55.5 C16.8 63 30 66.4 50 66.4 C70 66.4 83.2 63 84.5 55.5"
        stroke="#D88B55"
        strokeWidth="3.4"
        strokeLinecap="round"
        fill="none"
      />
      <Path
        d="M19.5 58.2 C22.6 62.6 33 64.6 50 64.6 C67 64.6 77.4 62.6 80.5 58.2"
        stroke="#F0B183"
        strokeWidth="1.2"
        strokeLinecap="round"
        fill="none"
        opacity="0.45"
      />

      <Circle cx="50" cy="60" r="1.1" fill="#D88B55" opacity="0.85" />
    </Svg>
  );
}
