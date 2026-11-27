import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Modal,
  ScrollView,
} from 'react-native';
import { Alert, Text, TextInput, useLanguage } from '../i18n';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useFocusEffect } from '@react-navigation/native';
import {
  collection,
  getDocs,
  addDoc,
  query,
  where,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import COLORS from '../theme/colors';
const GOOGLE_MAPS_API_KEY =
  require('../app.json')?.expo?.android?.config?.googleMaps?.apiKey;
const {
  getBookingStartTime,
  getBookingEndTime,
  isBookingCurrentlyActive,
} = require('../utils/bookingAvailability');

// ✅ Η λίστα των πόλεων — ΜΟΝΟ ΕΔΩ, στην αρχή του αρχείου
const CITIES = [
  { id: 'athens', name: 'Αθήνα', lat: 37.9838, lng: 23.7275 },
  { id: 'thessaloniki', name: 'Θεσσαλονίκη', lat: 40.6401, lng: 22.9444 },
  { id: 'patra', name: 'Πάτρα', lat: 38.2466, lng: 21.7346 },
  { id: 'irakleio', name: 'Ηράκλειο', lat: 35.3387, lng: 25.1442 },
  { id: 'larisa', name: 'Λάρισα', lat: 39.6390, lng: 22.4191 },
  { id: 'volos', name: 'Βόλος', lat: 39.3622, lng: 22.9477 },
  { id: 'ioannina', name: 'Ιωάννινα', lat: 39.6650, lng: 20.8537 },
  { id: 'chania', name: 'Χανιά', lat: 35.5138, lng: 24.0180 },
  { id: 'rhodes', name: 'Ρόδος', lat: 36.4351, lng: 28.2082 },
  { id: 'alexandroupoli', name: 'Αλεξανδρούπολη', lat: 40.8457, lng: 25.8743 },
  { id: 'kavala', name: 'Καβάλα', lat: 40.9396, lng: 24.4069 },
  { id: 'serres', name: 'Σέρρες', lat: 41.0852, lng: 23.5497 },
  { id: 'kalamata', name: 'Καλαμάτα', lat: 37.0389, lng: 22.1142 },
  { id: 'trikala', name: 'Τρίκαλα', lat: 39.5551, lng: 21.7680 },
  { id: 'kerkyra', name: 'Κέρκυρα', lat: 39.6243, lng: 19.9217 },
  { id: 'zakynthos', name: 'Ζάκυνθος', lat: 37.7870, lng: 20.8990 },
];

const getCityByName = (name) => CITIES.find(city => city.name === name);

export default function MapScreen({
  navigation,
  route,
  isBookingEnabled,
  onBookingUnavailable,
}) {
  const { language } = useLanguage();
  const [location, setLocation] = useState(null);
  const [spots, setSpots] = useState([]);
  const [selectedSpot, setSelectedSpot] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedCity, setSelectedCity] = useState('Θεσσαλονίκη');
  const [showCityPicker, setShowCityPicker] = useState(false);
  const [mapRegion, setMapRegion] = useState(null);
  const pendingSpotRegion = useRef(null);
  const [bookings, setBookings] = useState([]);
  const [currentTime, setCurrentTime] = useState(Date.now());

  // Modal προσθήκης θέσης
  const [showAddModal, setShowAddModal] = useState(false);
  const [newSpotTitle, setNewSpotTitle] = useState('');
  const [newSpotCode, setNewSpotCode] = useState('');
  const [newSpotAddress, setNewSpotAddress] = useState('');
  const [newSpotPrice, setNewSpotPrice] = useState('');
  const [newSpotAvailable, setNewSpotAvailable] = useState('');
  const [newSpotCity, setNewSpotCity] = useState('Θεσσαλονίκη');
  const [selectedCoordinates, setSelectedCoordinates] = useState(null);
  const [addingSpot, setAddingSpot] = useState(false);
  const [isGeocodingAddress, setIsGeocodingAddress] = useState(false);
  const [addressLookupStatus, setAddressLookupStatus] = useState('idle');
  const geocodeRequestId = useRef(0);
  const isAddressManuallyEdited = useRef(false);

  useEffect(() => {
    const now = Date.now();
    const transitions = bookings
      .flatMap((booking) => [
        getBookingStartTime(booking)?.getTime(),
        getBookingEndTime(booking)?.getTime(),
      ])
      .filter((time) => Number.isFinite(time) && time > now);
    const nextTransition = transitions.length ? Math.min(...transitions) : now + 60 * 1000;
    const timer = setTimeout(
      () => setCurrentTime(Date.now()),
      Math.min(nextTransition - now, 60 * 1000)
    );
    return () => clearTimeout(timer);
  }, [bookings, currentTime]);

  // Φόρτωση τοποθεσίας
  useEffect(() => {
    (async () => {
      try {
        let { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          setErrorMsg('Η άδεια τοποθεσίας απορρίφθηκε');
          setLoading(false);
          return;
        }
        let currentLocation = await Location.getCurrentPositionAsync({});
        setLocation(currentLocation);
      } catch (error) {
        setErrorMsg('Δεν μπόρεσε να βρει την τοποθεσία σας');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Ενημέρωση χάρτη όταν αλλάζει πόλη
  useEffect(() => {
    if (pendingSpotRegion.current?.city === selectedCity) {
      setMapRegion(pendingSpotRegion.current.region);
      pendingSpotRegion.current = null;
      return;
    }

    const cityCoords = getCityByName(selectedCity);
    if (cityCoords) {
      setMapRegion({
        latitude: cityCoords.lat,
        longitude: cityCoords.lng,
        latitudeDelta: 0.05,
        longitudeDelta: 0.05,
      });
    }
  }, [selectedCity]);

  // Ανανέωση θέσεων κάθε φορά που ανοίγει ο χάρτης.
  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      const requestedCity =
        typeof route?.params?.spotCity === 'string'
          ? route.params.spotCity
          : selectedCity;
      const requestedLatitude = Number(route?.params?.spotLatitude);
      const requestedLongitude = Number(route?.params?.spotLongitude);

      if (route?.params?.spotCity) {
        setSelectedCity(requestedCity);
        if (
          Number.isFinite(requestedLatitude) &&
          requestedLatitude >= -90 &&
          requestedLatitude <= 90 &&
          Number.isFinite(requestedLongitude) &&
          requestedLongitude >= -180 &&
          requestedLongitude <= 180
        ) {
          const spotRegion = {
            latitude: requestedLatitude,
            longitude: requestedLongitude,
            latitudeDelta: 0.02,
            longitudeDelta: 0.02,
          };
          if (requestedCity === selectedCity) {
            setMapRegion(spotRegion);
          } else {
            pendingSpotRegion.current = {
              city: requestedCity,
              region: spotRegion,
            };
          }
        }
        navigation.setParams({
          spotCity: undefined,
          spotLatitude: undefined,
          spotLongitude: undefined,
        });
      }

      const fetchSpots = async () => {
        try {
          const q = query(collection(db, 'spots'), where('city', '==', requestedCity));
          const querySnapshot = await getDocs(q);
          const data = [];
          querySnapshot.forEach((doc) => {
            data.push({ ...doc.data(), id: doc.id });
          });
          if (isActive) setSpots(data);
        } catch (error) {
          console.error('❌ Σφάλμα φόρτωσης θέσεων:', error);
        }
      };
      fetchSpots();
      return () => {
        isActive = false;
      };
    }, [
      navigation,
      route?.params?.spotCity,
      route?.params?.spotLatitude,
      route?.params?.spotLongitude,
      selectedCity,
    ])
  );

  // Ανανέωση κρατήσεων κάθε φορά που ο χάρτης επιστρέφει στο προσκήνιο.
  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      const fetchBookings = async () => {
        try {
          const now = new Date();
          const today = now.toISOString().split('T')[0];
          const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000)
            .toISOString()
            .split('T')[0];
          const activeBookingsQuery = query(
            collection(db, 'bookings'),
            where('endTime', '>', Timestamp.fromDate(now)),
            where('status', 'in', ['paid', 'confirmed', 'checked_in'])
          );
          const legacyBookingsQuery = query(
            collection(db, 'bookings'),
            where('date', 'in', [yesterday, today]),
            where('status', 'in', ['paid', 'confirmed', 'checked_in'])
          );
          const [activeSnapshot, legacySnapshot] = await Promise.all([
            getDocs(activeBookingsQuery),
            getDocs(legacyBookingsQuery),
          ]);
          const bookingDocs = new Map();
          [...activeSnapshot.docs, ...legacySnapshot.docs].forEach((bookingDoc) => {
            bookingDocs.set(bookingDoc.id, bookingDoc.data());
          });
          if (isActive) setBookings([...bookingDocs.values()]);
        } catch (error) {
          console.error('❌ Σφάλμα φόρτωσης κρατήσεων:', error);
        }
      };

      fetchBookings();

      return () => {
        isActive = false;
      };
    }, [])
  );

  const activeBookings = bookings.filter((booking) =>
    isBookingCurrentlyActive(booking, new Date(currentTime))
  );
  const bookedSpotIds = activeBookings
    .map((booking) => booking.spotId)
    .filter((spotId) => typeof spotId === 'string' && spotId.length > 0);
  const checkedInSpotIds = activeBookings
    .filter(
      (booking) =>
        booking.checkInStatus === 'checked_in' ||
        booking.checkInStatus === 'checked-in'
    )
    .map((booking) => booking.spotId)
    .filter((spotId) => typeof spotId === 'string' && spotId.length > 0);

  const reverseGeocodeCoordinate = async (coordinate, requestId) => {
    if (typeof GOOGLE_MAPS_API_KEY !== 'string' || !GOOGLE_MAPS_API_KEY.trim()) {
      console.error('Google Maps API key is missing from app.json configuration.');
      setIsGeocodingAddress(false);
      setAddressLookupStatus('error');
      return;
    }

    try {
      const response = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${coordinate.latitude},${coordinate.longitude}&language=el&region=gr&key=${encodeURIComponent(GOOGLE_MAPS_API_KEY)}`
      );
      if (!response.ok) {
        throw new Error(`Google Geocoding API request failed (${response.status}).`);
      }

      const result = await response.json();
      if (requestId !== geocodeRequestId.current) return;

      const formattedAddress = result.results?.[0]?.formatted_address;
      if (result.status === 'OK' && formattedAddress) {
        if (!isAddressManuallyEdited.current) {
          setNewSpotAddress(formattedAddress);
        }
        setAddressLookupStatus('success');
      } else if (result.status === 'ZERO_RESULTS') {
        setAddressLookupStatus('not-found');
      } else {
        throw new Error(
          result.error_message || `Google Geocoding API returned ${result.status}.`
        );
      }
    } catch (error) {
      if (requestId !== geocodeRequestId.current) return;
      console.error('Reverse geocoding failed:', error);
      setAddressLookupStatus('error');
    } finally {
      if (requestId === geocodeRequestId.current) {
        setIsGeocodingAddress(false);
      }
    }
  };

  const handleLongPress = (event) => {
    const { coordinate } = event.nativeEvent;
    const requestId = ++geocodeRequestId.current;
    setSelectedCoordinates(coordinate);
    setNewSpotTitle('');
    setNewSpotCode('');
    setNewSpotAddress('');
    setNewSpotPrice('');
    setNewSpotAvailable('');
    setNewSpotCity(selectedCity);
    isAddressManuallyEdited.current = false;
    setAddressLookupStatus('idle');
    setIsGeocodingAddress(true);
    setShowAddModal(true);
    reverseGeocodeCoordinate(coordinate, requestId);
  };

  const handleAddressChange = (address) => {
    isAddressManuallyEdited.current = true;
    geocodeRequestId.current += 1;
    setIsGeocodingAddress(false);
    setAddressLookupStatus('idle');
    setNewSpotAddress(address);
  };

  const handleCancelAddSpot = () => {
    geocodeRequestId.current += 1;
    setIsGeocodingAddress(false);
    setShowAddModal(false);
  };

  const handleAddSpotFromMap = async () => {
    if (!newSpotTitle || !newSpotCode || !newSpotPrice) {
      Alert.alert('Σφάλμα', 'Συμπληρώστε τίτλο, κωδικό και τιμή.');
      return;
    }

    const numericPrice = Number(newSpotPrice.trim());
    if (!Number.isFinite(numericPrice) || numericPrice < 2) {
      Alert.alert('Σφάλμα', 'Η ελάχιστη τιμή είναι 2,00 € ανά ώρα.');
      return;
    }

    setAddingSpot(true);

    try {
      const user = auth.currentUser;
      const newSpot = {
        title: newSpotTitle.trim(),
        spotCode: newSpotCode.toUpperCase().trim(),
        address: newSpotAddress.trim() || `Θέση στον χάρτη, ${selectedCity}`,
        price: numericPrice,
        available: newSpotAvailable || '09:00 - 17:00',
        latitude: selectedCoordinates.latitude,
        longitude: selectedCoordinates.longitude,
        city: newSpotCity || selectedCity,
        ownerId: user?.uid || 'demo_owner',
        active: true,
        createdAt: serverTimestamp(),
      };

      const docRef = await addDoc(collection(db, 'spots'), newSpot);
      setSpots([...spots, { id: docRef.id, ...newSpot }]);

      Alert.alert('Επιτυχία!', `Η θέση "${newSpotTitle}" προστέθηκε!`);
      setShowAddModal(false);
      setNewSpotTitle('');
      setNewSpotCode('');
      setNewSpotAddress('');
      setNewSpotPrice('');
      setNewSpotAvailable('');
      setNewSpotCity(selectedCity);
      setSelectedCoordinates(null);
    } catch (error) {
      Alert.alert('Σφάλμα', error.message || 'Δεν μπόρεσε να αποθηκευτεί η θέση.');
    } finally {
      setAddingSpot(false);
    }
  };

  const handleMarkerPress = (spot) => setSelectedSpot(spot);
  const handleCloseCard = () => setSelectedSpot(null);
  const handleBooking = (spot) => {
    if (!isBookingEnabled) {
      onBookingUnavailable();
      return;
    }

    if (bookedSpotIds.includes(spot.id)) {
      Alert.alert('🔴 Κλεισμένη Θέση', 'Αυτή η θέση είναι ήδη κλεισμένη για σήμερα.');
      return;
    }
    navigation.navigate('Κράτηση', { spot, spotId: spot.id });
  };

  const defaultRegion = {
    latitude: 40.6401,
    longitude: 22.9444,
    latitudeDelta: 0.05,
    longitudeDelta: 0.05,
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.citySelector} onPress={() => setShowCityPicker(true)}>
        <Text style={styles.citySelectorText}>📍 {selectedCity}</Text>
        <Text style={styles.citySelectorArrow}>▼</Text>
      </TouchableOpacity>

      <MapView
        provider={PROVIDER_GOOGLE}
        style={styles.map}
        region={mapRegion || defaultRegion}
        showsUserLocation={true}
        showsMyLocationButton={true}
        onPress={handleCloseCard}
        onLongPress={handleLongPress}
      >
        {spots.map((spot) => {
          const lat = Number(spot.latitude);
          const lng = Number(spot.longitude);
          if (
            Number.isFinite(lat) &&
            lat >= -90 &&
            lat <= 90 &&
            Number.isFinite(lng) &&
            lng >= -180 &&
            lng <= 180
          ) {
            return (
              <Marker
                key={spot.id}
                coordinate={{ latitude: lat, longitude: lng }}
                title={spot.title}
                description={`${spot.price} ${language === 'en' ? '€/hour' : '€/ώρα'}`}
                onPress={() => handleMarkerPress(spot)}
                pinColor={
                  bookedSpotIds.includes(spot.id)
                    ? 'red'
                    : selectedSpot?.id === spot.id
                    ? COLORS.secondary
                    : COLORS.primary
                }
              />
            );
          }
          return null;
        })}
      </MapView>

      {selectedSpot && (
        <View style={styles.card}>
          <TouchableOpacity style={styles.closeButton} onPress={handleCloseCard}>
            <Text style={styles.closeText}>✕</Text>
          </TouchableOpacity>

          {bookedSpotIds.includes(selectedSpot.id) && (
            <Text style={styles.bookedBadge}>🔴 ΚΛΕΙΣΜΕΝΗ</Text>
          )}
          {checkedInSpotIds.includes(selectedSpot.id) && (
            <Text style={styles.checkedInMessage}>✅ CHECK-IN ΟΛΟΚΛΗΡΩΘΗΚΕ</Text>
          )}

          <View style={styles.bar}>
            <Text style={styles.barLabel}>🏷️ Τίτλος</Text>
            <Text style={styles.barValue}>{selectedSpot.title}</Text>
          </View>

          <View style={styles.bar}>
            <Text style={styles.barLabel}>🔑 Κωδικός</Text>
            <Text style={styles.barValue}>{selectedSpot.spotCode || 'Δεν έχει'}</Text>
          </View>

          <View style={styles.bar}>
            <Text style={styles.barLabel}>💰 Τιμή</Text>
            <Text style={styles.barValue}>{selectedSpot.price} €/ώρα</Text>
          </View>

          <View style={styles.bar}>
            <Text style={styles.barLabel}>🕐 Ώρες</Text>
            <Text style={styles.barValue}>{selectedSpot.available || '09:00 - 17:00'}</Text>
          </View>

          <Text style={styles.addressText}>📍 {selectedSpot.address}</Text>

          <TouchableOpacity
            style={[
              styles.bookButton,
              bookedSpotIds.includes(selectedSpot.id) && styles.bookButtonDisabled,
            ]}
            onPress={() => handleBooking(selectedSpot)}
            disabled={bookedSpotIds.includes(selectedSpot.id)}
          >
            <View style={styles.bookButtonContent}>
              <Ionicons
                name={bookedSpotIds.includes(selectedSpot.id) ? 'close-circle-outline' : 'calendar-outline'}
                size={18}
                color={COLORS.white}
              />
              <Text style={styles.bookButtonText}>
                {bookedSpotIds.includes(selectedSpot.id) ? 'Κλεισμένη' : 'Κράτηση'}
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      )}

      {/* Modal Προσθήκης Θέσης */}
      <Modal visible={showAddModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>📍 Νέα Θέση</Text>
              <Text style={styles.modalSubtitle}>
                Συντεταγμένες: {selectedCoordinates?.latitude?.toFixed(4)}, {selectedCoordinates?.longitude?.toFixed(4)}
              </Text>

              <Text style={styles.label}>Τίτλος *</Text>
              <TextInput
                style={styles.input}
                placeholder="π.χ. Πυλωτή Αριστοτέλους"
                value={newSpotTitle}
                onChangeText={setNewSpotTitle}
              />

              <Text style={styles.label}>Κωδικός Θέσης *</Text>
              <TextInput
                style={styles.input}
                placeholder="π.χ. A12, B3, 105"
                value={newSpotCode}
                onChangeText={setNewSpotCode}
                autoCapitalize="characters"
              />

              <Text style={styles.label}>Διεύθυνση *</Text>
              <TextInput
                style={styles.input}
                placeholder="π.χ. Αριστοτέλους 12, Θεσσαλονίκη"
                value={newSpotAddress}
                onChangeText={handleAddressChange}
              />
              {isGeocodingAddress ? (
                <ActivityIndicator
                  style={styles.addressLookupIndicator}
                  size="small"
                  color={COLORS.primary}
                />
              ) : addressLookupStatus === 'not-found' ? (
                <Text style={styles.addressLookupMessage}>
                  Δεν βρέθηκε διεύθυνση. Συμπληρώστε την χειροκίνητα.
                </Text>
              ) : addressLookupStatus === 'error' ? (
                <Text style={styles.addressLookupMessage}>
                  Δεν ήταν δυνατή η αναζήτηση διεύθυνσης. Συμπληρώστε την χειροκίνητα.
                </Text>
              ) : null}

              <Text style={styles.label}>Τιμή (€/ώρα) *</Text>
              <TextInput
                style={styles.input}
                placeholder="π.χ. 2.00"
                keyboardType="numeric"
                value={newSpotPrice}
                onChangeText={setNewSpotPrice}
              />

              <Text style={styles.label}>Ώρες διαθεσιμότητας</Text>
              <TextInput
                style={styles.input}
                placeholder="π.χ. 10:00 - 18:00"
                value={newSpotAvailable}
                onChangeText={setNewSpotAvailable}
              />

              <Text style={styles.label}>Πόλη *</Text>
              <TextInput
                style={styles.input}
                placeholder="π.χ. Θεσσαλονίκη"
                value={newSpotCity}
                onChangeText={setNewSpotCity}
              />

              <View style={styles.modalButtonRow}>
                <TouchableOpacity
                  style={[styles.modalButton, styles.modalCancelButton]}
                  onPress={handleCancelAddSpot}
                >
                  <Text style={styles.modalButtonText}>Ακύρωση</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.modalButton,
                    styles.modalSaveButton,
                    (addingSpot || isGeocodingAddress) && styles.buttonDisabled,
                  ]}
                  onPress={handleAddSpotFromMap}
                  disabled={addingSpot || isGeocodingAddress}
                >
                  <Text style={styles.modalButtonText}>
                    {addingSpot ? 'Αποθήκευση...' : '💾 Αποθήκευση'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Modal Επιλογής Πόλης */}
      <Modal visible={showCityPicker} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Επέλεξε Πόλη</Text>
              {CITIES.map((city) => (
                <TouchableOpacity
                  key={city.id}
                  style={[styles.cityOption, selectedCity === city.name && styles.cityOptionActive]}
                  onPress={() => {
                    setSelectedCity(city.name);
                    setShowCityPicker(false);
                  }}
                >
                  <Text style={[styles.cityOptionText, selectedCity === city.name && styles.cityOptionTextActive]}>
                    {city.name}
                  </Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity style={styles.modalCloseButton} onPress={() => setShowCityPicker(false)}>
                <Text style={styles.modalCloseText}>Κλείσιμο</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  map: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background, padding: 20 },
  citySelector: { position: 'absolute', top: 20, left: 20, zIndex: 10, backgroundColor: COLORS.white, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20, flexDirection: 'row', alignItems: 'center', elevation: 5 },
  citySelectorText: { fontSize: 16, fontWeight: 'bold', color: COLORS.text },
  citySelectorArrow: { fontSize: 14, color: COLORS.textLight, marginLeft: 8 },
  card: { position: 'absolute', bottom: 100, left: 20, right: 20, backgroundColor: COLORS.surface, borderRadius: 18, padding: 18, elevation: 6, shadowColor: '#101828', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 12, borderWidth: 1, borderColor: COLORS.border },
  closeButton: { position: 'absolute', top: 10, right: 14, zIndex: 10 },
  closeText: { fontSize: 18, color: '#999', fontWeight: 'bold' },
  bookedBadge: { backgroundColor: '#ffebee', color: '#c62828', fontWeight: 'bold', textAlign: 'center', padding: 6, borderRadius: 8, marginBottom: 10 },
  checkedInMessage: { color: '#15803d', fontWeight: 'bold', textAlign: 'center', marginBottom: 10 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  barLabel: { fontSize: 14, fontWeight: '600', color: COLORS.textLight },
  barValue: { fontSize: 16, fontWeight: 'bold', color: COLORS.text },
  addressText: { fontSize: 13, color: COLORS.textLight, marginTop: 8, marginBottom: 10, fontStyle: 'italic' },
  bookButton: { backgroundColor: COLORS.primary, paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  bookButtonContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  bookButtonDisabled: { backgroundColor: '#ccc' },
  bookButtonText: { color: COLORS.white, fontWeight: 'bold', fontSize: 16 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center' },
  modalScroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  modalContent: { backgroundColor: COLORS.white, borderRadius: 16, padding: 24, width: '100%' },
  modalTitle: { fontSize: 24, fontWeight: 'bold', color: COLORS.primary, textAlign: 'center', marginBottom: 4 },
  modalSubtitle: { fontSize: 12, color: COLORS.textLight, textAlign: 'center', marginBottom: 16 },
  label: { fontSize: 14, fontWeight: '600', color: COLORS.text, marginTop: 10, marginBottom: 4 },
  input: { backgroundColor: COLORS.white, borderRadius: 10, padding: 12, fontSize: 16, borderWidth: 1, borderColor: COLORS.border },
  addressLookupIndicator: { marginTop: 8, alignSelf: 'flex-start' },
  addressLookupMessage: { fontSize: 12, color: COLORS.textLight, marginTop: 6 },
  modalButtonRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20, gap: 10 },
  modalButton: { flex: 1, padding: 14, borderRadius: 10, alignItems: 'center' },
  modalCancelButton: { backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.border },
  modalSaveButton: { backgroundColor: COLORS.primary },
  modalButtonText: { color: COLORS.white, fontWeight: 'bold', fontSize: 16 },
  buttonDisabled: { opacity: 0.6 },
  modalCloseButton: { marginTop: 16, padding: 14, borderRadius: 10, backgroundColor: COLORS.background, alignItems: 'center' },
  modalCloseText: { fontSize: 16, fontWeight: 'bold', color: COLORS.textLight },
  cityOption: { padding: 14, borderRadius: 10, marginBottom: 8, backgroundColor: COLORS.background },
  cityOptionActive: { backgroundColor: COLORS.primary },
  cityOptionText: { fontSize: 16, color: COLORS.text, textAlign: 'center' },
  cityOptionTextActive: { color: COLORS.white },
});