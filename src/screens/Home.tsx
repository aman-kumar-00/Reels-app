import React, { useCallback, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import {
  useFocusEffect,
  useNavigation,
} from '@react-navigation/native';

const BACKEND_URL = 'http://localhost:5000';

type Reel = {
  _id: string;
  title: string;
  videoUrl: string;
  publicId: string;
  description?: string;
  likes: number;
  views: number;
  createdAt: string;
  updatedAt: string;
};

type ReelsResponse = {
  success: boolean;
  count: number;
  data: Reel[];
  message?: string;
};

// Convert Cloudinary video URL into a thumbnail URL
const getThumbnailUrl = (videoUrl: string) => {
  return videoUrl
    .replace(
      '/video/upload/',
      '/video/upload/so_0,f_jpg,w_600,h_850,c_fill/',
    )
    .replace(/\.[^/.]+$/, '.jpg');
};

const formatViews = (views: number) => {
  if (views >= 1000000) {
    return `${(views / 1000000).toFixed(1)}M`;
  }

  if (views >= 1000) {
    return `${(views / 1000).toFixed(1)}K`;
  }

  return String(views);
};

const Home = () => {
  const navigation = useNavigation<any>();
  const reelsListRef = useRef<FlatList<Reel>>(null);

  const [reels, setReels] = useState<Reel[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('Drama');
  const [selectedFilter, setSelectedFilter] = useState('Popular');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const displayedReels =
    selectedFilter === 'Most Liked'
      ? [...reels].sort(
        (a, b) => (b.likes || 0) - (a.likes || 0),
      )
      : reels;


  const fetchReels = async () => {
    try {
      setLoading(true);
      setError('');

      const response = await fetch(
        `${BACKEND_URL}/api/reels`,
      );

      if (!response.ok) {
        throw new Error(
          `Server error: ${response.status}`,
        );
      }

      const result =
        (await response.json()) as ReelsResponse;

      if (result.success) {
        setReels(result.data);
      } else {
        setError(
          result.message || 'Failed to load reels',
        );
      }
    } catch (err) {
      console.error('HOME REELS ERROR:', err);

      setError(
        'Unable to load reels. Check your backend connection.',
      );
    } finally {
      setLoading(false);
    }
  };

  // Refresh whenever Home tab is opened and return the grid to the top.
  useFocusEffect(
    useCallback(() => {
      reelsListRef.current?.scrollToOffset({
        offset: 0,
        animated: false,
      });
      fetchReels();
    }, []),
  );

  // Keep the reel grid aligned at the top when a tab/filter is selected.
  const resetGridPosition = () => {
    reelsListRef.current?.scrollToOffset({
      offset: 0,
      animated: false,
    });
  };

  // Open selected reel inside For You
  const openReel = (reelId: string) => {
    navigation.navigate('ForYou', {
      reelId: reelId,
    });
  };

  const renderReel = ({
    item,
  }: {
    item: Reel;
  }) => {
    const thumbnailUrl = getThumbnailUrl(
      item.videoUrl,
    );






    // Debugging logs for thumbnail and video URLs
    console.log('VIDEO URL:', item.videoUrl);
    console.log('THUMBNAIL URL:', thumbnailUrl);

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.9}
        onPress={() => openReel(item._id)}>

        {/* Thumbnail */}
        <View style={styles.imageContainer}>
          <Image
            source={{ uri: thumbnailUrl }}
            style={styles.thumbnail}
            resizeMode="cover"
          />

          {/* Play button */}
          <View
            pointerEvents="none"
            style={styles.playButton}>
            <Text style={styles.playIcon}>
              ▶
            </Text>
          </View>



          {/* Views */}
          <View style={styles.viewsContainer}>
            <Text style={styles.viewsText}>
              🔥 {formatViews(item.views)}
            </Text>
          </View>
        </View>

        {/* Title */}
        <Text
          style={styles.title}
          numberOfLines={2}>
          {item.title}
        </Text>


      </TouchableOpacity>
    );
  };


  // Render Most Liked reels in YouTube-style horizontal layout
  const renderMostLikedReel = ({
    item,
  }: {
    item: Reel;
  }) => {
    const thumbnailUrl = item.videoUrl
      .replace(
        '/video/upload/',
        '/video/upload/so_0,f_jpg,w_600,h_338,c_fill/',
      )
      .replace(/\.[^/.]+$/, '.jpg');

    return (
      <TouchableOpacity
        style={styles.mostLikedCard}
        activeOpacity={0.9}
        onPress={() => openReel(item._id)}>

        {/* Landscape thumbnail */}
        <View style={styles.mostLikedImageContainer}>
          <Image
            source={{ uri: thumbnailUrl }}
            style={styles.mostLikedThumbnail}
            resizeMode="cover"
          />

          <View
            pointerEvents="none"
            style={styles.playButton}>
            <Text style={styles.playIcon}>▶</Text>
          </View>
        </View>

        {/* Video details */}
        <View style={styles.mostLikedDetails}>
          <Text
            style={styles.mostLikedTitle}
            numberOfLines={2}>
            {item.title}
          </Text>

          <Text style={styles.mostLikedMeta}>
            ❤️ {formatViews(item.likes)} likes
          </Text>

          <Text style={styles.mostLikedMeta}>
            🔥 {formatViews(item.views)} views
          </Text>
        </View>
      </TouchableOpacity>
    );
  };


  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator
          size="large"
          color="#ff3b30"
        />

        <Text style={styles.loadingText}>
          Loading reels...
        </Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>
          {error}
        </Text>

        <TouchableOpacity
          style={styles.retryButton}
          onPress={fetchReels}>
          <Text style={styles.retryText}>
            Retry
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>

      {/* Category */}
      <View style={styles.categoryRow}>
        <TouchableOpacity
          onPress={() => {
            resetGridPosition();
            setSelectedCategory('Drama');
          }}>
          <Text
            style={
              selectedCategory === 'Drama'
                ? styles.activeCategory
                : styles.category
            }>
            Drama
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            resetGridPosition();
            setSelectedCategory('Anime');
          }}>
          <Text
            style={
              selectedCategory === 'Anime'
                ? styles.activeCategory
                : styles.category
            }>
            Anime
          </Text>
        </TouchableOpacity>
      </View>

      {/* Filters */}
      <ScrollView
        horizontal
        style={{ flexGrow: 0, flexShrink: 0 }}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}>

        <TouchableOpacity
          onPress={() => {
            resetGridPosition();
            setSelectedFilter('Popular');
          }}
          style={
            selectedFilter === 'Popular'
              ? styles.activeFilter
              : styles.filter
          }>
          <Text
            style={
              selectedFilter === 'Popular'
                ? styles.activeFilterText
                : styles.filterText
            }>
            Popular
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            resetGridPosition();
            setSelectedFilter('New');
          }}
          style={
            selectedFilter === 'New'
              ? styles.activeFilter
              : styles.filter
          }>
          <Text
            style={
              selectedFilter === 'New'
                ? styles.activeFilterText
                : styles.filterText
            }>
            New
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            resetGridPosition();
            setSelectedFilter('Most Liked');
          }}
          style={
            selectedFilter === 'Most Liked'
              ? styles.activeFilter
              : styles.filter
          }>
          <Text
            style={
              selectedFilter === 'Most Liked'
                ? styles.activeFilterText
                : styles.filterText
            }>
            Most Liked
          </Text>
        </TouchableOpacity>

      </ScrollView>

      {/* Reel Grid */}

      <FlatList
        ref={reelsListRef}
        key={selectedFilter === 'Most Liked' ? 'most-liked-list' : 'reel-grid'}
        style={{ flex: 1 }}
        data={displayedReels}
        keyExtractor={item => item._id}
        renderItem={
          selectedFilter === 'Most Liked'
            ? renderMostLikedReel
            : renderReel
        }
        numColumns={selectedFilter === 'Most Liked' ? 1 : 2}
        showsVerticalScrollIndicator={false}
        columnWrapperStyle={
          selectedFilter === 'Most Liked'
            ? undefined
            : styles.columnWrapper
        }
        contentContainerStyle={styles.gridContent}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={5}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>
              No reels available
            </Text>
          </View>
        }
      />

    </View>
  );
};

export default Home;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0b090c',
    paddingTop: 15,
  },

  categoryRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginBottom: 15,
    gap: 30,
  },

  activeCategory: {
    color: '#ffffff',
    fontSize: 28,
    fontWeight: '500',
    borderBottomWidth: 3,
    borderBottomColor: '#ffffff',
    paddingBottom: 5,
  },

  category: {
    color: '#999999',
    fontSize: 28,
    fontWeight: '500',
  },

  filterRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 20,
    marginBottom: 15,
    gap: 10,
  },

  activeFilter: {
    backgroundColor: '#3a373b',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 8,
  },

  filter: {
    backgroundColor: '#242125',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 8,
  },

  activeFilterText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: 'bold',
  },

  filterText: {
    color: '#999999',
    fontSize: 15,
    fontWeight: 'bold',
  },

  gridContent: {
    paddingHorizontal: 12,
    paddingBottom: 20,
  },

  columnWrapper: {
    justifyContent: 'space-between',
    marginBottom: 12,
  },

  card: {
    width: '48.5%',
    backgroundColor: '#211f22',
    borderRadius: 12,
    overflow: 'hidden',
  },

  imageContainer: {
    width: '100%',
    aspectRatio: 0.72,
    position: 'relative',
  },

  thumbnail: {
    width: '100%',
    height: '100%',
  },

  playButton: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 50,
    height: 50,
    marginLeft: -25,
    marginTop: -25,
    borderRadius: 25,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  playIcon: {
    color: '#ffffff',
    fontSize: 22,
    marginLeft: 3,
  },


  viewsContainer: {
    position: 'absolute',
    right: 7,
    bottom: 7,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },

  viewsText: {
    color: '#ffffff',
    fontSize: 12,
  },

  title: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '500',
    paddingHorizontal: 10,
    paddingTop: 8,
    lineHeight: 22,
  },



  center: {
    flex: 1,
    backgroundColor: '#0b090c',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  loadingText: {
    color: '#aaaaaa',
    marginTop: 10,
  },

  errorText: {
    color: '#ff6b6b',
    textAlign: 'center',
    marginBottom: 20,
  },

  retryButton: {
    backgroundColor: '#ff3b30',
    paddingHorizontal: 25,
    paddingVertical: 10,
    borderRadius: 8,
  },

  retryText: {
    color: '#ffffff',
    fontWeight: 'bold',
  },

  emptyContainer: {
    width: '100%',
    alignItems: 'center',
    paddingTop: 50,
  },

  emptyText: {
    color: '#888888',
    fontSize: 16,
  },


  mostLikedCard: {
  flexDirection: 'row',
  width: '100%',
  height: 150,
  backgroundColor: '#211f22',
  borderRadius: 12,
  overflow: 'hidden',
  marginBottom: 12,
},

  mostLikedImageContainer: {
  width: '42%',
  height: '100%',
  position: 'relative',
},


  mostLikedThumbnail: {
    width: '100%',
    height: '100%',
  },

  mostLikedDetails: {
    flex: 1,
    padding: 10,
    justifyContent: 'center',
    gap: 6,
  },

  mostLikedTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },

  mostLikedMeta: {
    color: '#aaaaaa',
    fontSize: 12,
  },




});