// A 0-10 slider with a notch for every level.
// You can tap a spot on the bar, drag along it, or use the - and + buttons.
//
// React Native has no built-in slider, so this one is drawn with plain
// Views. A "PanResponder" turns finger movement into a number.

import { useRef, useState } from 'react';
import { PanResponder, Pressable, View } from 'react-native';

import { Text } from '@/components/app-text';

type Props = {
  value: number;                  // the current level
  onChange: (level: number) => void;
  min?: number;
  max?: number;
};

const ACCENT = '#257de0';
const SIDE_PADDING = 16;          // space either side so the end notches are not cut off
const TRACK_HEIGHT = 44;

export function ActivitySlider({ value, onChange, min = 0, max = 10 }: Props) {

  // The width of the bar in pixels (measured once it is drawn)
  const [width, setWidth] = useState(0);

  // The PanResponder is made only once, so it must read the LATEST width
  // and onChange from "refs" instead of from the first render.
  const widthRef = useRef(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // Turns a finger position (x pixels from the left) into a level
  function levelFromX(x: number) {
    const usable = widthRef.current - SIDE_PADDING * 2;
    if (usable <= 0) return;
    const ratio = Math.min(1, Math.max(0, (x - SIDE_PADDING) / usable));
    onChangeRef.current(Math.round(min + ratio * (max - min)));
  }

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => levelFromX(e.nativeEvent.locationX),
      onPanResponderMove: (e) => levelFromX(e.nativeEvent.locationX),
      // Do not let the page scroll steal the drag
      onPanResponderTerminationRequest: () => false,
    })
  ).current;

  const usable = Math.max(0, width - SIDE_PADDING * 2);
  const ratio = (value - min) / (max - min);
  const levels = Array.from({ length: max - min + 1 }, (_, i) => min + i);

  const stepButtonStyle = {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#888888',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>

      <Pressable
        onPress={() => onChange(Math.max(min, value - 1))}
        accessibilityLabel="Lower the activity level"
        style={stepButtonStyle}
      >
        <Text style={{ fontSize: 18 }}>-</Text>
      </Pressable>

      {/* The bar you touch. Everything inside ignores touches ("none"),
          so the finger position is always measured on this outer View. */}
      <View
        {...pan.panHandlers}
        onLayout={(e) => {
          widthRef.current = e.nativeEvent.layout.width;
          setWidth(e.nativeEvent.layout.width);
        }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Usual activity level"
        accessibilityValue={{ min, max, now: value }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'increment') onChange(Math.min(max, value + 1));
          if (e.nativeEvent.actionName === 'decrement') onChange(Math.max(min, value - 1));
        }}
        style={{ flex: 1, height: TRACK_HEIGHT, justifyContent: 'center' }}
      >
        <View pointerEvents="none" style={{ height: TRACK_HEIGHT }}>

          {/* The grey line, and the coloured part up to the chosen level */}
          <View
            style={{
              position: 'absolute', left: SIDE_PADDING, width: usable,
              top: TRACK_HEIGHT / 2 - 2, height: 4, borderRadius: 2,
              backgroundColor: '#88888855',
            }}
          />
          <View
            style={{
              position: 'absolute', left: SIDE_PADDING, width: usable * ratio,
              top: TRACK_HEIGHT / 2 - 2, height: 4, borderRadius: 2,
              backgroundColor: ACCENT,
            }}
          />

          {/* One small notch per level */}
          {levels.map((level) => (
            <View
              key={level}
              style={{
                position: 'absolute',
                left: SIDE_PADDING + ((level - min) / (max - min)) * usable - 3,
                top: TRACK_HEIGHT / 2 - 3,
                width: 6, height: 6, borderRadius: 3,
                backgroundColor: level <= value ? ACCENT : '#888888',
              }}
            />
          ))}

          {/* The round handle on the chosen level, with its number */}
          <View
            style={{
              position: 'absolute',
              left: SIDE_PADDING + ratio * usable - 14,
              top: TRACK_HEIGHT / 2 - 14,
              width: 28, height: 28, borderRadius: 14,
              backgroundColor: ACCENT,
              alignItems: 'center', justifyContent: 'center',
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: 'bold' }}>
              {value}
            </Text>
          </View>

        </View>
      </View>

      <Pressable
        onPress={() => onChange(Math.min(max, value + 1))}
        accessibilityLabel="Raise the activity level"
        style={stepButtonStyle}
      >
        <Text style={{ fontSize: 18 }}>+</Text>
      </Pressable>

    </View>
  );
}
