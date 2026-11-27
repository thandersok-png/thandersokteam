import React, { useState, useCallback } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
}
from 'react-native';
import { Text, TextInput, Alert } from '../i18n';
import { useFocusEffect } from '@react-navigation/native';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import * as Location from 'expo-location';
import { auth, db } from '../firebase';
import COLORS from '../theme/colors';

export default function AddSpotScreen({ navigation }) {
  const [title, setTitle] = useState('');
  const [spotCode, setSpotCode] = useState('');
  const [address, setAddress] = useState('');
  const [price, setPrice] = useState('');
  const [city, setCity] = useState('Θεσσαλονίκη');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState('');

  const clearForm = () => {
    setTitle('');
    setSpotCode('');
    setAddress('');
    setPrice('');
    setCity('Θεσσαλονίκη');
    setLatitude('');
    setLongitude('');
    setMessage('');
  };

  useFocusEffect(
    useCallback(() => {
      clearForm();
      return () => {};
    }, [])
  );

  const handleUseCurrentLocation = async () => {
    setLocating(true);
    setMessage('');

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setMessage('Χρειάζεται άδεια τοποθεσίας για αυτόματες συντεταγμένες.');
        return;
      }

      const currentLocation = await Location.getCurrentPositionAsync({});
      setLatitude(String(currentLocation.coords.latitude));
      setLongitude(String(currentLocation.coords.longitude));
    } catch (error) {
      console.error('Σφάλμα λήψης τοποθεσίας:', error);
      Alert.alert('Σφάλμα', 'Δεν ήταν δυνατή η λήψη της τρέχουσας τοποθεσίας.');
    } finally {
      setLocating(false);
    }
  };

  const handleAddSpot = async () => {
    if (
      !title.trim() ||
      !spotCode.trim() ||
      !address.trim() ||
      !price.trim() ||
      !city.trim() ||
      !latitude.trim() ||
      !longitude.trim()
    ) {
      setMessage('Συμπληρώστε όλα τα πεδία.');
      return;
    }

    const numericPrice = Number(price.trim());
    if (!Number.isFinite(numericPrice) || numericPrice < 2) {
      setMessage('Η ελάχιστη τιμή είναι 2,00 € ανά ώρα.');
      return;
    }

    const numericLatitude = Number(latitude.trim().replace(',', '.'));
    const numericLongitude = Number(longitude.trim().replace(',', '.'));
    if (
      !Number.isFinite(numericLatitude) ||
      numericLatitude < -90 ||
      numericLatitude > 90 ||
      !Number.isFinite(numericLongitude) ||
      numericLongitude < -180 ||
      numericLongitude > 180
    ) {
      setMessage('Εισάγετε έγκυρο γεωγραφικό πλάτος και μήκος.');
      return;
    }

    setLoading(true);

    try {
      const user = auth.currentUser;
      const normalizedCity = city.trim();

      const newSpot = {
        title: title.trim(),
        spotCode: spotCode.toUpperCase().trim(),
        address: address.trim(),
        price: numericPrice,
        available: '09:00 - 17:00',
        latitude: numericLatitude,
        longitude: numericLongitude,
        city: normalizedCity,
        ownerId: user?.uid || 'demo_owner',
        active: true,
        createdAt: serverTimestamp(),
      };

      await addDoc(collection(db, 'spots'), newSpot);
      setMessage('Η θέση αποθηκεύτηκε.');
      clearForm();
      navigation.navigate('Χάρτης', {
        spotCity: normalizedCity,
        spotLatitude: numericLatitude,
        spotLongitude: numericLongitude,
      });
    } catch (error) {
      console.log('Σφάλμα:', error?.message || error);
      setMessage('Δεν μπόρεσε να αποθηκευτεί η θέση.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
    >
      <Text style={styles.header}>Νέα Θέση</Text>

      <TouchableOpacity
        style={[styles.button, loading && styles.buttonDisabled]}
        onPress={handleAddSpot}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text style={styles.buttonText}>Αποθήκευση Θέσης</Text>
        )}
      </TouchableOpacity>

      {message ? <Text style={styles.message}>{message}</Text> : null}

      <Text style={styles.label}>Τίτλος *</Text>
      <TextInput
        style={styles.input}
        placeholder="π.χ. Πυλωτή Αριστοτέλους"
        value={title}
        onChangeText={setTitle}
      />

      <Text style={styles.label}>Κωδικός Θέσης *</Text>
      <TextInput
        style={styles.input}
        placeholder="π.χ. A12, B3, 105"
        value={spotCode}
        onChangeText={setSpotCode}
        autoCapitalize="characters"
      />

      <Text style={styles.label}>Διεύθυνση *</Text>
      <TextInput
        style={styles.input}
        placeholder="π.χ. Αριστοτέλους 12, Θεσσαλονίκη"
        value={address}
        onChangeText={setAddress}
      />

      <Text style={styles.label}>Τιμή (€/ώρα) *</Text>
      <TextInput
        style={styles.input}
        placeholder="π.χ. 2.00"
        keyboardType="numeric"
        value={price}
        onChangeText={setPrice}
      />

      <Text style={styles.label}>Πόλη *</Text>
      <TextInput
        style={styles.input}
        placeholder="π.χ. Θεσσαλονίκη"
        value={city}
        onChangeText={setCity}
      />

      <Text style={styles.label}>Γεωγραφικό πλάτος *</Text>
      <TextInput
        style={styles.input}
        placeholder="π.χ. 40.6401"
        keyboardType="decimal-pad"
        value={latitude}
        onChangeText={setLatitude}
      />

      <Text style={styles.label}>Γεωγραφικό μήκος *</Text>
      <TextInput
        style={styles.input}
        placeholder="π.χ. 22.9444"
        keyboardType="decimal-pad"
        value={longitude}
        onChangeText={setLongitude}
      />

      <TouchableOpacity
        style={[styles.locationButton, locating && styles.buttonDisabled]}
        onPress={handleUseCurrentLocation}
        disabled={locating || loading}
      >
        {locating ? (
          <ActivityIndicator color={COLORS.white} />
        ) : (
          <Text style={styles.buttonText}>Χρήση τρέχουσας τοποθεσίας</Text>
        )}
      </TouchableOpacity>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: 20,
    paddingTop: 50,
  },
  contentContainer: {
    paddingBottom: 48,
  },
  header: {
    fontSize: 28,
    fontWeight: 'bold',
    color: COLORS.primary,
    textAlign: 'center',
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 12,
    marginBottom: 4,
  },
  input: {
    backgroundColor: COLORS.white,
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  message: {
    color: '#b71c1c',
    fontWeight: '600',
    marginTop: 12,
  },
  button: {
    backgroundColor: COLORS.primary,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 8,
  },
  buttonDisabled: {
    backgroundColor: '#999',
  },
  locationButton: {
    backgroundColor: COLORS.secondary,
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 16,
  },
  buttonText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 18,
  },
});
