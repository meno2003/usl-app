import { View, Text, Image } from 'react-native';

/**
 * Circular avatar: remote photo when `photoURL` is set, otherwise initials.
 */
export function PlayerAvatar({
  photoURL,
  initials,
  size = 44,
  fallbackBg = '#E23F44',
  style,
  initialsStyle,
  imageStyle,
}) {
  const dim = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View
      style={[
        { overflow: 'hidden', backgroundColor: fallbackBg, justifyContent: 'center', alignItems: 'center' },
        dim,
        style,
      ]}
    >
      {photoURL ? (
        <Image
          source={{ uri: photoURL }}
          style={[dim, imageStyle]}
          resizeMode="cover"
        />
      ) : (
        <Text
          style={[{ color: 'white', fontWeight: 'bold', fontSize: Math.max(11, size * 0.34) }, initialsStyle]}
          numberOfLines={1}
        >
          {initials}
        </Text>
      )}
    </View>
  );
}
