import Video from 'react-native-video';
import { Video as CompressorVideo } from 'react-native-compressor';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import RNFS from 'react-native-fs';

import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  BackHandler,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Animated,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

import { launchImageLibrary } from 'react-native-image-picker';



import { uploadReel } from '../service/cloudinaryUpload';

import { BACKEND_URL } from '../config/api';

const MAX_VIDEO_DURATION = 60; // seconds
const MAX_VIDEO_SIZE = 25 * 1024 * 1024; // 25 MB

const Create = () => {
  const auth = useAuth();
  const [videoUri, setVideoUri] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const [uploading, setUploading] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const loadingBarPosition = React.useRef(new Animated.Value(-100)).current;


  // ==========================================
  // OPEN GALLERY
  // ==========================================

  const openGallery = async () => {
    if (!auth.user) {
      Alert.alert(
        'Sign In Required',
        'Please sign in to upload a reel.',
      );
      return;
    }

    if (uploading || isCompressing) {
      return;
    }

    const result = await launchImageLibrary({
      mediaType: 'video',
      selectionLimit: 1,
    });

    if (result.didCancel) {
      return;
    }

    if (result.errorCode) {
      console.log(
        'Gallery error:',
        result.errorMessage,
      );

      Alert.alert(
        'Gallery Error',
        result.errorMessage ||
        'Unable to open gallery.',
      );

      return;
    }

    const selectedVideo = result.assets?.[0];

    if (selectedVideo?.duration && selectedVideo.duration > 60) {
  Alert.alert(
    'Video Too Long',
    'Please select a video that is 60 seconds or shorter.',
  );
  return;
}

    
if (selectedVideo?.uri) {
  // Validate video duration before compression
  if (
    selectedVideo.duration != null &&
    selectedVideo.duration > MAX_VIDEO_DURATION
  ) {
    Alert.alert(
      'Video Too Long',
      'Please select a video that is 60 seconds or shorter.',
    );
    return;
  }

  try {
    console.log('Starting video compression...');

    setIsCompressing(true);

    const compressedUri = await CompressorVideo.compress(
      selectedVideo.uri,
      {
        // Manual mode lets us control output resolution and bitrate.
        // maxSize is the height for portrait or width for landscape.
        compressionMethod: 'manual',
        maxSize: 1280,
        bitrate: 3_000_000,
      },
      progress => {
        console.log(`Compression progress: ${progress}`);
      },
    );

    if (!compressedUri) {
      throw new Error('Compression returned an empty URI');
    }

    console.log('Compressed video URI:', compressedUri);

    // Check compressed file size
    const filePath = compressedUri.replace(/^file:\/\//, '');
    const fileInfo = await RNFS.stat(filePath);

    const compressedSize = Number(fileInfo.size);

    console.log(
      `Compressed size: ${(compressedSize / (1024 * 1024)).toFixed(2)} MB`,
    );

    if (compressedSize > MAX_VIDEO_SIZE) {
      Alert.alert(
        'Video Too Large',
        'The compressed video exceeds 25 MB. Please choose a smaller video.',
      );
      return;
    }

    setVideoUri(compressedUri);

  } catch (error) {
    console.error('VIDEO COMPRESSION ERROR:', error);

    Alert.alert(
      'Compression Failed',
      'Unable to process this video. Please try another video.',
    );
  } finally {
    setIsCompressing(false);
  }
}

  };

  // Animate the loading bar while video compression is running.
  useEffect(() => {
    if (!isCompressing) {
      loadingBarPosition.stopAnimation();
      loadingBarPosition.setValue(-100);
      return;
    }

    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(loadingBarPosition, {
          toValue: 260,
          duration: 1200,
          useNativeDriver: true,
        }),
        Animated.timing(loadingBarPosition, {
          toValue: -100,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );

    animation.start();

    return () => animation.stop();
  }, [isCompressing, loadingBarPosition]);

  // ==========================================
  // ANDROID BACK BUTTON
  // ==========================================

  useEffect(() => {
    const backAction = () => {
      if (videoUri && !uploading) {
        setVideoUri(null);
        return true;
      }

      return false;
    };

    const backHandler =
      BackHandler.addEventListener(
        'hardwareBackPress',
        backAction,
      );

    return () => backHandler.remove();
  }, [videoUri, uploading]);

  // ==========================================
  // UPLOAD REEL
  // ==========================================

  const handleUpload = async () => {
    if (!videoUri) {
      Alert.alert(
        'Select Video',
        'Please select a video first.',
      );
      return;
    }

    if (!title.trim()) {
      Alert.alert(
        'Title Required',
        'Please enter a title for your reel.',
      );
      return;
    }

    try {
      setUploading(true);

      // ==========================================
      // STEP 1: UPLOAD VIDEO TO CLOUDINARY
      // ==========================================

      console.log(
        'Starting Cloudinary upload...',
      );

      const cloudinaryResult = await uploadReel(
        videoUri,
        undefined,
        auth.token,
      );

      console.log(
        'CLOUDINARY RESULT:',
        cloudinaryResult,
      );

      // ==========================================
      // STEP 2: SAVE REEL TO MONGODB
      // ==========================================

      console.log(
        'Saving reel to MongoDB...',
      );

      const databaseResponse = await fetch(
        `${BACKEND_URL}/api/reels`,
        {
          method: 'POST',

          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${auth.token}`,
          },

          body: JSON.stringify({
            title: title.trim(),

            videoUrl:
              cloudinaryResult.secure_url,

            publicId:
              cloudinaryResult.public_id,

            description:
              description.trim(),
          }),
        },
      );

      if (!databaseResponse.ok) {
        const errorText =
          await databaseResponse.text();

        console.log(
          'DATABASE ERROR:',
          errorText,
        );

        throw new Error(
          `MongoDB request failed: ${databaseResponse.status}`,
        );
      }

      const databaseResult =
        await databaseResponse.json();

      console.log(
        'MONGODB RESULT:',
        databaseResult,
      );

      // ==========================================
      // SUCCESS
      // ==========================================

      Alert.alert(
        'Upload Successful',
        'Your reel has been uploaded successfully.',
        [
          {
            text: 'OK',
            onPress: () => {
              setVideoUri(null);
              setTitle('');
              setDescription('');
            },
          },
        ],
      );
    } catch (error) {
      console.error(
        'UPLOAD ERROR:',
        error,
      );

      Alert.alert(
        'Upload Failed',
        String(error),
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={['top']}>

      {!videoUri ? (
        // ==========================================
        // SELECT VIDEO SCREEN
        // ==========================================

        <View style={styles.selectContainer}>
          <Text style={styles.title}>
            Create Reel
          </Text>

          <TouchableOpacity
            style={styles.selectButton}
            onPress={openGallery}
            activeOpacity={0.8}>

            <Text style={styles.selectIcon}>
              🖼
            </Text>

            <Text style={styles.selectButtonText}>
              Select Video
            </Text>
          </TouchableOpacity>

          <Text style={styles.subtitle}>
            Choose a video from your gallery
          </Text>
        </View>
      ) : (
        // ==========================================
        // PREVIEW + DETAILS
        // ==========================================

        <KeyboardAvoidingView
          style={styles.keyboardContainer}
          behavior={
            Platform.OS === 'ios'
              ? 'padding'
              : 'height'
          }>

          <ScrollView
            style={styles.previewScroll}
            contentContainerStyle={
              styles.previewContent
            }
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled">

            <Text style={styles.previewTitle}>
              Preview
            </Text>

            <Video
              source={{ uri: videoUri }}
              style={styles.video}
              resizeMode="contain"
              paused={true}
              repeat={false}
              controls={true}
              onError={error => {
                console.log('Compressed video preview error:', error);
                Alert.alert(
                  'Preview Error',
                  'Unable to play the compressed video.',
                );
              }}
            />

            {/* Title */}

            <TextInput
              style={styles.input}
              placeholder="Reel title"
              placeholderTextColor="#777"
              value={title}
              onChangeText={setTitle}
              editable={!uploading}
              returnKeyType="next"
            />

            {/* Description */}

            <TextInput
              style={[
                styles.input,
                styles.descriptionInput,
              ]}
              placeholder="Description (optional)"
              placeholderTextColor="#777"
              value={description}
              onChangeText={setDescription}
              editable={!uploading}
              multiline={true}
              textAlignVertical="top"
            />

            {/* Upload Button */}

            <TouchableOpacity
              style={[
                styles.uploadButton,
                uploading &&
                styles.disabledButton,
              ]}
              onPress={handleUpload}
              activeOpacity={0.8}
              disabled={uploading}>

              {uploading ? (
                <>
                  <ActivityIndicator
                    size="small"
                    color="#ffffff"
                  />

                  <Text
                    style={
                      styles.uploadButtonText
                    }>
                    Uploading...
                  </Text>
                </>
              ) : (
                <Text
                  style={
                    styles.uploadButtonText
                  }>
                  Upload Reel
                </Text>
              )}
            </TouchableOpacity>

            {/* Extra space for keyboard + tab bar */}

            <View style={styles.bottomSpace} />

          </ScrollView>

        </KeyboardAvoidingView>
      )}

       {isCompressing && (
        <View style={styles.loadingOverlay}>
          <View style={styles.loadingCard}>
            <ActivityIndicator size="large" color="#8B5CF6" />
            <Text style={styles.loadingTitle}>Please wait...</Text>
            <View style={styles.loadingTrack}>
              <Animated.View
                style={[
                  styles.loadingFill,
                  { transform: [{ translateX: loadingBarPosition }] },
                ]}
              />
            </View>
          </View>
        </View>
      )}


    </SafeAreaView>
  );
};

export default Create;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0b090c',
  },

  keyboardContainer: {
    flex: 1,
  },

  // ==========================================
  // SELECT SCREEN
  // ==========================================

  selectContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },

  title: {
    color: '#ffffff',
    fontSize: 28,
    fontWeight: '600',
    marginBottom: 30,
  },

  selectButton: {
    width: '85%',
    backgroundColor: '#ff3b30',
    borderRadius: 12,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },

  selectIcon: {
    fontSize: 28,
    marginBottom: 6,
  },

  selectButtonText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
  },

  subtitle: {
    color: '#999999',
    fontSize: 15,
    marginTop: 14,
  },

  // ==========================================
  // PREVIEW SCREEN
  // ==========================================

  previewScroll: {
    flex: 1,
  },

  previewContent: {
    alignItems: 'center',
    paddingBottom: 30,
  },

  previewTitle: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '600',
    marginTop: 10,
    marginBottom: 10,
  },

  video: {
    width: '100%',
    height: 500,
    backgroundColor: '#000000',
  },

  // ==========================================
  // INPUTS
  // ==========================================

  input: {
    backgroundColor: '#211f22',
    color: '#ffffff',
    width: '90%',
    borderRadius: 10,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 16,
    marginTop: 15,
  },

  descriptionInput: {
    height: 100,
    textAlignVertical: 'top',
  },

  // ==========================================
  // UPLOAD BUTTON
  // ==========================================

  uploadButton: {
    width: '90%',
    backgroundColor: '#ff3b30',
    borderRadius: 10,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
    flexDirection: 'row',
    gap: 10,
  },

  disabledButton: {
    opacity: 0.7,
  },

  uploadButtonText: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '600',
  },

  bottomSpace: {
    height: 100,
  },

  loadingOverlay: {
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  zIndex: 100,
  backgroundColor: 'rgba(0, 0, 0, 0.75)',
  justifyContent: 'center',
  alignItems: 'center',
  padding: 24,
},

   loadingCard: {
    width: '85%',
    maxWidth: 320,
    padding: 25,
    borderRadius: 18,
    backgroundColor: '#1C1C1E',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#333333',
  },

  loadingTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginVertical: 18,
  },

  loadingTrack: {
    width: '100%',
    height: 5,
    backgroundColor: '#38383A',
    borderRadius: 10,
    overflow: 'hidden',
  },

  loadingFill: {
    width: 80,
    height: '100%',
    backgroundColor: '#8B5CF6',
    borderRadius: 10,
  },
});