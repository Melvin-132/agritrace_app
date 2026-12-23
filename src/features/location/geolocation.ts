export function getGeolocationErrorMessage(error: GeolocationPositionError) {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return 'Accès à la localisation refusé. Autorise-la dans les paramètres du navigateur et de Windows.'
    case error.POSITION_UNAVAILABLE:
      return 'La position est indisponible. Vérifie que la localisation est activée sur cet appareil.'
    case error.TIMEOUT:
      return 'La recherche de position a expiré. Réessaie dans un endroit mieux couvert.'
    default:
      return 'La position n’a pas pu être obtenue. Réessaie.'
  }
}

export function isLocationAvailableInCurrentContext() {
  return window.isSecureContext && 'geolocation' in navigator
}
