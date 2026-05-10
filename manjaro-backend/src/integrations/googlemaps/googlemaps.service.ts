import axios from 'axios';
import { env } from '../../config/env';
import { logger } from '../../config/logger';

const MAPS_BASE = 'https://maps.googleapis.com/maps/api';

// ============================================================
// Types
// ============================================================

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface GeocodingResult {
  formattedAddress: string;
  latitude: number;
  longitude: number;
  placeId: string;
}

export interface DistanceResult {
  distanceMeters: number;
  distanceKm: number;
  durationSeconds: number;
  durationText: string;
  distanceText: string;
}

// ============================================================
// Geocoding: Address → Lat/Lng
// ============================================================

export const geocodeAddress = async (
  address: string
): Promise<GeocodingResult | null> => {
  try {
    const { data } = await axios.get(`${MAPS_BASE}/geocode/json`, {
      params: { address, key: env.GOOGLE_MAPS_API_KEY },
    });

    if (data.status !== 'OK' || !data.results?.[0]) return null;

    const result = data.results[0];
    const loc = result.geometry.location;

    return {
      formattedAddress: result.formatted_address,
      latitude: loc.lat,
      longitude: loc.lng,
      placeId: result.place_id,
    };
  } catch (error) {
    logger.error('Geocoding error:', error);
    return null;
  }
};

// ============================================================
// Reverse Geocoding: Lat/Lng → Address
// ============================================================

export const reverseGeocode = async (
  lat: number,
  lng: number
): Promise<string | null> => {
  try {
    const { data } = await axios.get(`${MAPS_BASE}/geocode/json`, {
      params: { latlng: `${lat},${lng}`, key: env.GOOGLE_MAPS_API_KEY },
    });

    if (data.status !== 'OK' || !data.results?.[0]) return null;
    return data.results[0].formatted_address;
  } catch {
    return null;
  }
};

// ============================================================
// Distance Matrix: Multi-leg distance calculation
// Used for ride pricing: home → pickup → dropoff → home
// ============================================================

export const getDistanceMatrix = async (
  origins: LatLng[],
  destinations: LatLng[]
): Promise<DistanceResult[][]> => {
  try {
    const originsStr = origins.map((o) => `${o.latitude},${o.longitude}`).join('|');
    const destinationsStr = destinations
      .map((d) => `${d.latitude},${d.longitude}`)
      .join('|');

    const { data } = await axios.get(`${MAPS_BASE}/distancematrix/json`, {
      params: {
        origins: originsStr,
        destinations: destinationsStr,
        mode: 'driving',
        units: 'metric',
        key: env.GOOGLE_MAPS_API_KEY,
      },
    });

    if (data.status !== 'OK') {
      throw new Error(`Distance Matrix error: ${data.status}`);
    }

    return data.rows.map((row: { elements: Array<{ status: string; distance: { value: number; text: string }; duration: { value: number; text: string } }> }) =>
      row.elements.map((element: { status: string; distance: { value: number; text: string }; duration: { value: number; text: string } }) => {
        if (element.status !== 'OK') {
          return {
            distanceMeters: 0,
            distanceKm: 0,
            durationSeconds: 0,
            durationText: 'N/A',
            distanceText: 'N/A',
          };
        }
        return {
          distanceMeters: element.distance.value,
          distanceKm: element.distance.value / 1000,
          durationSeconds: element.duration.value,
          durationText: element.duration.text,
          distanceText: element.distance.text,
        };
      })
    );
  } catch (error) {
    logger.error('Distance Matrix error:', error);
    throw error;
  }
};

// ============================================================
// Ride Pricing Calculation
// Multi-leg: home → pickup → dropoff → home
// ============================================================

export interface RidePricingInput {
  driverHome: LatLng;
  pickupLocation: LatLng;
  dropoffLocation: LatLng;
  pricePerKm: number;
  isRoundTrip: boolean;
}

export interface RidePricingResult {
  totalDistanceKm: number;
  basePrice: number;
  finalPrice: number;
  breakdown: {
    homeToPickup: number;
    pickupToDropoff: number;
    dropoffToHome: number;
  };
}

export const calculateRidePrice = async (
  input: RidePricingInput
): Promise<RidePricingResult> => {
  const origins = [input.driverHome, input.pickupLocation, input.dropoffLocation];
  const destinations = [input.pickupLocation, input.dropoffLocation, input.driverHome];

  const matrix = await getDistanceMatrix(origins, destinations);

  const leg1 = matrix[0][0]; // home → pickup
  const leg2 = matrix[1][1]; // pickup → dropoff
  const leg3 = matrix[2][2]; // dropoff → home

  const totalDistanceKm = leg1.distanceKm + leg2.distanceKm + leg3.distanceKm;
  const basePrice = totalDistanceKm * input.pricePerKm;
  const finalPrice = input.isRoundTrip ? basePrice * 2 : basePrice;

  return {
    totalDistanceKm,
    basePrice,
    finalPrice,
    breakdown: {
      homeToPickup: leg1.distanceKm,
      pickupToDropoff: leg2.distanceKm,
      dropoffToHome: leg3.distanceKm,
    },
  };
};

// ============================================================
// Haversine distance (fallback when API unavailable)
// ============================================================

export const haversineDistanceKm = (from: LatLng, to: LatLng): number => {
  const R = 6371;
  const dLat = ((to.latitude - from.latitude) * Math.PI) / 180;
  const dLon = ((to.longitude - from.longitude) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((from.latitude * Math.PI) / 180) *
      Math.cos((to.latitude * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};
