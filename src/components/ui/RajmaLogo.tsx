import React from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

interface RajmaLogoProps {
  size?: number;
  showBackground?: boolean;
}

/**
 * Rajma Chawal mark: a bowl of kidney beans and rice.
 * Drawn as vector art so it scales cleanly and avoids emoji-as-icon.
 */
export function RajmaLogo({ size = 40, showBackground = true }: RajmaLogoProps): React.ReactElement {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {showBackground ? <Rect x="0" y="0" width="100" height="100" rx="26" fill="#947dff" /> : null}

      {/* steam */}
      <Path
        d="M36 30 C31 24 38 20 34 13"
        stroke="#ffffff"
        strokeOpacity={0.45}
        strokeWidth={3.4}
        strokeLinecap="round"
        fill="none"
      />
      <Path
        d="M52 27 C48 21 55 17 51 10"
        stroke="#ffffff"
        strokeOpacity={0.32}
        strokeWidth={3.4}
        strokeLinecap="round"
        fill="none"
      />
      <Path
        d="M67 31 C63 25 70 21 66 15"
        stroke="#ffffff"
        strokeOpacity={0.4}
        strokeWidth={3.4}
        strokeLinecap="round"
        fill="none"
      />

      {/* bowl */}
      <Path d="M16 52 H84 C84 73 69 88 50 88 C31 88 16 73 16 52 Z" fill="#f6efe3" />
      <Path d="M16 52 H84" stroke="#e2d6c2" strokeWidth={3.5} strokeLinecap="round" />
      <Path
        d="M24 66 C30 78 51 84 66 78"
        stroke="#ffffff"
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeOpacity={0.7}
        fill="none"
      />

      {/* rice bed */}
      <Ellipse cx="50" cy="51" rx="29" ry="7.5" fill="#fff9ef" />

      {/* rice grains */}
      <G fill="#ffffff" stroke="#eadfcb" strokeWidth={0.8}>
        <Ellipse cx="34" cy="49" rx="4.6" ry="2" transform="rotate(-16 34 49)" />
        <Ellipse cx="44" cy="53" rx="4.4" ry="1.9" transform="rotate(12 44 53)" />
        <Ellipse cx="55" cy="48" rx="4.8" ry="2" transform="rotate(-8 55 48)" />
        <Ellipse cx="66" cy="52" rx="4.4" ry="1.9" transform="rotate(20 66 52)" />
        <Ellipse cx="48" cy="45" rx="4" ry="1.7" transform="rotate(8 48 45)" />
      </G>

      {/* rajma beans */}
      <G fill="#9b3a4a">
        <Path d="M30 40 C36 35 44 38 43 44 C42 50 35 52 30 48 C27 45 27 42 30 40 Z" />
        <Path d="M52 38 C59 35 65 39 64 45 C63 50 56 51 52 47 C50 44 50 40 52 38 Z" />
        <Path d="M40 47 C46 44 52 47 51 52 C50 57 44 58 40 55 C38 52 38 49 40 47 Z" opacity={0.92} />
      </G>
      <G fill="#c76a76" opacity={0.5}>
        <Ellipse cx="34" cy="42" rx="2.4" ry="1.2" transform="rotate(-18 34 42)" />
        <Ellipse cx="58" cy="42" rx="2.2" ry="1.1" transform="rotate(-10 58 42)" />
      </G>

      {/* garnish */}
      <Circle cx="64" cy="47" r="1.9" fill="#4be177" />
      <Circle cx="37" cy="45" r="1.6" fill="#4be177" />
      <Path
        d="M60 45 C63 43 65 45 64 48"
        stroke="#3ac36a"
        strokeWidth={1.4}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}
