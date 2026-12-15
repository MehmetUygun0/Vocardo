import { Platform, ViewStyle } from 'react-native';

type ShadowStyleOptions = {
  color: string;
  offset?: {
    width: number;
    height: number;
  };
  opacity?: number;
  radius?: number;
  elevation?: number;
};

function hexToRgb(hexColor: string) {
  const normalizedHex = hexColor.replace('#', '');
  const fullHex =
    normalizedHex.length === 3
      ? normalizedHex
          .split('')
          .map((character) => `${character}${character}`)
          .join('')
      : normalizedHex;

  const parsedColor = Number.parseInt(fullHex, 16);

  if (Number.isNaN(parsedColor)) {
    return null;
  }

  return {
    red: (parsedColor >> 16) & 255,
    green: (parsedColor >> 8) & 255,
    blue: parsedColor & 255,
  };
}

export function createShadowStyle({
  color,
  offset = { width: 0, height: 8 },
  opacity = 0.12,
  radius = 12,
  elevation = 3,
}: ShadowStyleOptions): ViewStyle {
  if (Platform.OS === 'web') {
    const rgb = hexToRgb(color);
    const webColor = rgb
      ? `rgba(${rgb.red}, ${rgb.green}, ${rgb.blue}, ${opacity})`
      : color;

    return {
      boxShadow: `${offset.width}px ${offset.height}px ${radius}px ${webColor}`,
    } as ViewStyle;
  }

  return {
    shadowColor: color,
    shadowOffset: offset,
    shadowOpacity: opacity,
    shadowRadius: radius,
    elevation,
  };
}
