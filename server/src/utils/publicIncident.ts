// Public views never interpolate user-written titles, descriptions or addresses.
export function publicTitle(category?: string) {
  return (category || 'Incident').replace(/_/g, ' ') + ' report';
}

export function publicArea(point: { latitude: number; longitude: number }, category?: string) {
  const precision = category === 'Medical' || category === 'Other' ? 1 : 2;
  return {
    latitude: Number(point.latitude.toFixed(precision)),
    longitude: Number(point.longitude.toFixed(precision)),
    address: 'Approximate area',
  };
}
