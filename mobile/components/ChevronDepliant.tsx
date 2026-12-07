import { useEffect, useRef } from "react";
import { Animated, Easing } from "react-native";
import { Ionicons } from "@expo/vector-icons";

/** Chevron d'un élément dépliable : il pivote en douceur d'un demi-tour quand l'élément s'ouvre. */
export function ChevronDepliant({ ouvert, size = 16, color }: { ouvert: boolean; size?: number; color: string }) {
  const p = useRef(new Animated.Value(ouvert ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(p, { toValue: ouvert ? 1 : 0, duration: 220, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start();
  }, [ouvert, p]);
  const rotation = p.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] });
  return (
    <Animated.View style={{ transform: [{ rotate: rotation }] }}>
      <Ionicons name="chevron-down" size={size} color={color} />
    </Animated.View>
  );
}
