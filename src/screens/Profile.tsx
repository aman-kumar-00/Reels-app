import React, { useCallback, useState } from 'react';
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ActivityIndicator,
} from 'react-native';

import { useFocusEffect } from '@react-navigation/native';

import { useAuth } from '../context/AuthContext';

type LikedReel = {
  _id: string;
  title: string;
  videoUrl: string;
  description?: string;
  likes: number;
  views: number;
};

type LikedReelsResponse = {
  success: boolean;
  count: number;
  data: LikedReel[];
  message?: string;
};


type HistoryReel = {
  _id: string;
  title: string;
  videoUrl: string;
  description?: string;
  likes: number;
  views: number;
  viewedAt: string;
  userId?: {
    _id: string;
    name?: string;
  } | null;
};

type WatchHistoryResponse = {
  success: boolean;
  count: number;
  data: HistoryReel[];
  message?: string;
};

const BACKEND_URL = 'http://localhost:5000';



const getReelThumbnail = (videoUrl: string) => {
  return videoUrl
    .replace(
      '/video/upload/',
      '/video/upload/so_0,f_jpg,w_360,c_fill/',
    )
    .replace(/\.(mp4|mov|webm|mkv)(\?.*)?$/i, '.jpg$2');
};

const Profile = ({ navigation }: any) => {
  const { user, token, logout } = useAuth();

  const [selectedTab, setSelectedTab] = useState('History');


  const [likedReels, setLikedReels] = useState<LikedReel[]>([]);
  const [likedReelsLoading, setLikedReelsLoading] = useState(false);
  const [likedReelsError, setLikedReelsError] = useState('');


  const [myReels, setMyReels] = useState<LikedReel[]>([]);
  const [myReelsLoading, setMyReelsLoading] = useState(false);
  const [myReelsError, setMyReelsError] = useState('');


  //history reels state
  const [historyReels, setHistoryReels] = useState<HistoryReel[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');


  useFocusEffect(
    useCallback(() => {
      if (selectedTab !== 'Like') {
        return;
      }

      if (!user || !token) {
        setLikedReels([]);
        setLikedReelsError('');
        setLikedReelsLoading(false);
        return;
      }

      let isActive = true;

      const fetchLikedReels = async () => {
        try {
          setLikedReelsLoading(true);
          setLikedReelsError('');

          const response = await fetch(
            `${BACKEND_URL}/api/reels/liked`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            },
          );

          const result =
            (await response.json()) as LikedReelsResponse;

          if (!response.ok || !result.success) {
            throw new Error(
              result.message || 'Failed to load liked reels',
            );
          }

          if (isActive) {
            setLikedReels(result.data || []);
          }
        } catch (error) {
          console.error('FETCH LIKED REELS ERROR:', error);

          if (isActive) {
            setLikedReelsError(
              error instanceof Error
                ? error.message
                : 'Failed to load liked reels',
            );
          }
        } finally {
          if (isActive) {
            setLikedReelsLoading(false);
          }
        }
      };

      fetchLikedReels();

      return () => {
        isActive = false;
      };
    }, [selectedTab, user, token]),
  );

  //history reels fetch

  useFocusEffect(
    useCallback(() => {
      if (selectedTab !== 'History') {
        return;
      }

      if (!user || !token) {
        setHistoryReels([]);
        return;
      }

      let isActive = true;

      const fetchWatchHistory = async () => {
        try {
          setHistoryLoading(true);
          setHistoryError('');

          const response = await fetch(
            `${BACKEND_URL}/api/reels/history`,
            {
              method: 'GET',
              headers: {
                Authorization: `Bearer ${token}`,
              },
            },
          );

          const result =
            (await response.json()) as WatchHistoryResponse;

          if (!response.ok || !result.success) {
            throw new Error(
              result.message || 'Failed to fetch watch history',
            );
          }

          if (isActive) {
            setHistoryReels(result.data || []);

            console.log(
              'WATCH HISTORY FETCHED:',
              result.count,
            );
          }
        } catch (error) {
          console.error('FETCH WATCH HISTORY ERROR:', error);

          if (isActive) {
            setHistoryError(
              error instanceof Error
                ? error.message
                : 'Failed to load watch history',
            );
          }
        } finally {
          if (isActive) {
            setHistoryLoading(false);
          }
        }
      };

      fetchWatchHistory();

      return () => {
        isActive = false;
      };
    }, [selectedTab, user, token]),
  );




  useFocusEffect(
    useCallback(() => {
      if (selectedTab !== 'My Reels') {
        return;
      }

      if (!user || !token) {
        setMyReels([]);
        setMyReelsError('');
        setMyReelsLoading(false);
        return;
      }

      let isActive = true;

      const fetchMyReels = async () => {
        try {
          setMyReelsLoading(true);
          setMyReelsError('');

          const response = await fetch(
            `${BACKEND_URL}/api/reels/mine`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            },
          );

          const result = (await response.json()) as LikedReelsResponse;

          if (!response.ok || !result.success) {
            throw new Error(result.message || 'Failed to load your reels');
          }

          if (isActive) {
            setMyReels(result.data || []);
          }
        } catch (error) {
          console.error('FETCH MY REELS ERROR:', error);

          if (isActive) {
            setMyReelsError(
              error instanceof Error
                ? error.message
                : 'Failed to load your reels',
            );
          }
        } finally {
          if (isActive) {
            setMyReelsLoading(false);
          }
        }
      };

      fetchMyReels();

      return () => {
        isActive = false;
      };
    }, [selectedTab, user, token]),
  );

  const openLikedReel = (reelId: string) => {
    navigation.navigate('ForYou', { reelId });
  };


  const handleDeleteReel = (reelId: string) => {
    Alert.alert(
      'Delete Reel',
      'Are you sure you want to permanently delete this reel?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const response = await fetch(
                `${BACKEND_URL}/api/reels/${reelId}`,
                {
                  method: 'DELETE',
                  headers: {
                    Authorization: `Bearer ${token}`,
                  },
                },
              );

              const result = (await response.json()) as {
                success?: boolean;
                message?: string;
              };

              if (!response.ok || !result.success) {
                throw new Error(result.message || 'Failed to delete reel');
              }

              setMyReels(current =>
                current.filter(reel => reel._id !== reelId),
              );

              Alert.alert('Success', 'Your reel has been deleted.');
            } catch (error) {
              console.error('DELETE REEL ERROR:', error);

              Alert.alert(
                'Delete Failed',
                error instanceof Error
                  ? error.message
                  : 'Unable to delete reel. Please try again.',
              );
            }
          },
        },
      ],
    );
  };


  const tabs = [
    'History',
    'My Reels',
    'Like',
    'Reminder',
    'Settings',
  ];

  const handleSignIn = () => {
    navigation.getParent()?.navigate('Login');
  };


  ///     account                     ///////////
  ////       delete                  //////////


  const handleDeleteAccount = () => {
    if (!user || !token) {
      Alert.alert('Sign in required', 'Please sign in first.');
      return;
    }

    Alert.alert(
      'Delete Account Permanently?',
      'This will permanently delete your account, uploaded videos, reels, likes and comments. This action cannot be undone.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete Account',
          style: 'destructive',
          onPress: async () => {
            try {
              const response = await fetch(
                `${BACKEND_URL}/api/auth/delete-account`,
                {
                  method: 'DELETE',
                  headers: {
                    Authorization: `Bearer ${token}`,
                  },
                },
              );

              const result = (await response.json()) as {
                success?: boolean;
                message?: string;
              };

              if (!response.ok || !result.success) {
                throw new Error(
                  result.message || 'Account deletion failed',
                );
              }

              // Clear local authentication after successful deletion
              await logout();

              Alert.alert(
                'Account Deleted',
                'Your account and associated data have been deleted.',
              );
            } catch (error) {
              console.error('DELETE ACCOUNT ERROR:', error);

              Alert.alert(
                'Deletion Failed',
                error instanceof Error
                  ? error.message
                  : 'Unable to delete account. Please try again.',
              );
            }
          },
        },
      ],
    );
  };


  const handleLogout = () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            try {
              await logout();
            } catch (error) {
              console.log('Logout error:', error);

              Alert.alert(
                'Logout Failed',
                'Unable to logout. Please try again.',
              );
            }
          },
        },
      ],
    );
  };

  return (
    <View style={styles.container}>

      {/* ================= PROFILE HEADER ================= */}

      <View style={styles.profileHeader}>

        <View style={styles.profileLeft}>
          <View style={styles.profileImageContainer}>
            <Image
              source={require('../assets/user.png')}
              style={styles.profileImage}
              resizeMode="contain"
            />
          </View>

          <View style={styles.userInfo}>
            <Text style={styles.userName}>
              {user ? user.name : 'Guest'}
            </Text>

            <Text style={styles.userId}>
              ID: {user ? user.reelsAppId : '75084384767'}
            </Text>
          </View>
        </View>

        {/* RIGHT SIDE */}

        <View style={styles.headerRight}>

          {user ? (
            <TouchableOpacity
              onPress={handleLogout}
              activeOpacity={0.7}>
              <Text style={styles.logoutTop}>
                Logout
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={handleSignIn}
              activeOpacity={0.7}
              style={styles.signInButton}>
              <Text style={styles.signInText}>
                Sign in
              </Text>

              <Text style={styles.arrow}>
                ›
              </Text>
            </TouchableOpacity>
          )}

          {/* Settings icon */}

          <TouchableOpacity
            style={styles.settingsButton}
            activeOpacity={0.7}>
            <Text style={styles.settingsIcon}>
              ⚙
            </Text>
          </TouchableOpacity>

        </View>
      </View>


      {/* ================= ACCOUNT CARD ================= */}

      <View style={styles.accountCard}>

        <Text style={styles.accountTitle}>
          {user
            ? `Welcome back, ${user.name}`
            : 'Welcome to ReelsApp'}
        </Text>

        <Text style={styles.accountSubtitle}>
          {user
            ? 'Manage your ReelsApp account and preferences.'
            : 'Sign in to like, comment and save your favourite reels.'}
        </Text>

        {!user && (
          <TouchableOpacity
            style={styles.signInCardButton}
            onPress={handleSignIn}
            activeOpacity={0.8}>

            <Text style={styles.signInCardText}>
              Sign in
            </Text>

            <Text style={styles.cardArrow}>
              →
            </Text>

          </TouchableOpacity>
        )}

      </View>


      {/* ================= HORIZONTAL TABS ================= */}

      <View style={styles.tabsWrapper}>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsContainer}>

          {tabs.map(tab => {
            const isSelected = selectedTab === tab;

            return (
              <TouchableOpacity
                key={tab}
                style={styles.tab}
                onPress={() => setSelectedTab(tab)}
                activeOpacity={0.7}>

                <Text
                  style={[
                    styles.tabText,
                    isSelected && styles.selectedTabText,
                  ]}>
                  {tab}
                </Text>

                {isSelected && (
                  <View style={styles.tabUnderline} />
                )}

              </TouchableOpacity>
            );
          })}

        </ScrollView>

      </View>


      {/* ================= TAB CONTENT ================= */}

      <View style={styles.contentContainer}>


        {selectedTab === 'History' && (
          <View style={{ flex: 1 }}>
            {historyLoading ? (
              <View style={styles.emptyContainer}>
                <ActivityIndicator size="large" color="#fff" />
                <Text style={styles.emptyText}>
                  Loading watch history...
                </Text>
              </View>
            ) : historyError ? (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>
                  {historyError}
                </Text>
              </View>
            ) : !user ? (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>
                  Please sign in to see your history.
                </Text>
              </View>
            ) : historyReels.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyIcon}>◷</Text>
                <Text style={styles.emptyText}>
                  No watch history yet
                </Text>
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                {historyReels.map(reel => (
                  <TouchableOpacity
                    key={reel._id}
                    style={styles.myReelCard}
                    activeOpacity={0.8}
                    onPress={() => openLikedReel(reel._id)}
                  >
                    <View style={styles.myReelVideo}>
                      <Image
                        source={{
                          uri: getReelThumbnail(reel.videoUrl),
                        }}
                        style={styles.myReelThumbnail}
                        resizeMode="cover"
                      />
                    </View>

                    <View style={styles.myReelInfo}>
                      <View style={styles.myReelTitleArea}>
                        <Text
                          style={styles.myReelTitle}
                          numberOfLines={2}
                        >
                          {reel.title}
                        </Text>

                        <Text style={styles.historyCreator}>
                          {reel.userId?.name || 'Unknown creator'}
                        </Text>
                        
                        <Text style={styles.myReelViews}>
                          {reel.views} views · ♥ {reel.likes}
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>
        )}


        {selectedTab === 'My Reels' && (
          <View style={styles.myReelsContainer}>
            {myReelsLoading ? (
              <View style={styles.emptyContainer}>
                <ActivityIndicator size="large" color="#fff" />
                <Text style={styles.emptyText}>
                  Loading your reels...
                </Text>
              </View>
            ) : myReelsError ? (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>
                  {myReelsError}
                </Text>
              </View>
            ) : !user ? (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>
                  Please sign in to see your reels.
                </Text>
              </View>
            ) : myReels.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyIcon}>🎬</Text>
                <Text style={styles.emptyText}>
                  You haven't uploaded any reels yet.
                </Text>
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                {myReels.map(reel => (
                  <View key={reel._id} style={styles.myReelCard}>
                    <TouchableOpacity
                      style={styles.myReelVideo}
                      activeOpacity={0.8}
                      onPress={() => openLikedReel(reel._id)}>
                      <Image
                        source={{ uri: getReelThumbnail(reel.videoUrl) }}
                        style={styles.myReelThumbnail}
                        resizeMode="cover"
                      />
                    </TouchableOpacity>

                    <View style={styles.myReelInfo}>
                      <TouchableOpacity
                        style={styles.myReelTitleArea}
                        activeOpacity={0.8}
                        onPress={() => openLikedReel(reel._id)}>
                        <Text
                          style={styles.myReelTitle}
                          numberOfLines={2}>
                          {reel.title}
                        </Text>

                        <Text style={styles.myReelViews}>
                          {reel.views} views
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.myReelMenu}
                        activeOpacity={0.7}
                        onPress={() => handleDeleteReel(reel._id)}>
                        <Text style={styles.myReelMenuText}>⋮</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        )}

        {selectedTab === 'Like' && (
          <View style={styles.likedReelsContainer}>

            {likedReelsLoading ? (
              <View style={styles.emptyContainer}>
                <ActivityIndicator size="large" color="#fff" />
                <Text style={styles.emptyText}>
                  Loading liked reels...
                </Text>
              </View>
            ) : likedReelsError ? (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>
                  {likedReelsError}
                </Text>
              </View>
            ) : likedReels.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyIcon}>♡</Text>
                <Text style={styles.emptyText}>
                  No liked reels yet
                </Text>
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.likedReelsGrid}>
                  {likedReels.map(reel => (
                    <TouchableOpacity
                      key={reel._id}
                      style={styles.likedReelCard}
                      activeOpacity={0.8}
                      onPress={() => openLikedReel(reel._id)}>

                      <Image
                        source={{
                          uri: getReelThumbnail(reel.videoUrl),
                        }}
                        style={styles.likedReelThumbnail}
                        resizeMode="cover"
                      />

                      <View style={styles.likedReelOverlay}>
                        <Text style={styles.likedReelLikes}>
                          ♥ {reel.likes}
                        </Text>
                      </View>

                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
            )}

          </View>
        )}

        {selectedTab === 'Reminder' && (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>
              🔔
            </Text>

            <Text style={styles.emptyText}>
              No reminders yet
            </Text>
          </View>
        )}

        {selectedTab === 'Settings' && (
          <View style={styles.settingsContainer}>
            <Text style={styles.settingsHeading}>
              Account Settings
            </Text>

            {user ? (
              <TouchableOpacity
                style={styles.deleteAccountButton}
                activeOpacity={0.8}
                onPress={handleDeleteAccount}>
                <Text style={styles.deleteAccountText}>
                  Delete Account
                </Text>
              </TouchableOpacity>
            ) : (
              <Text style={styles.settingsDescription}>
                Sign in to manage your account.
              </Text>
            )}

            <Text style={styles.settingsDescription}>
              Permanently remove your account and associated data.
            </Text>
          </View>
        )}

      </View>

    </View>
  );
};

export default Profile;


/* ===================================================== */
/*                         STYLES                        */
/* ===================================================== */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#080808',
    paddingTop: 45,
  },

  /* ================= HEADER ================= */

  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',

    paddingHorizontal: 20,
    marginBottom: 20,
  },

  profileLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },

  profileImageContainer: {
    width: 64,
    height: 64,

    borderRadius: 32,

    backgroundColor: '#292929',

    alignItems: 'center',
    justifyContent: 'center',

    marginRight: 14,
  },

  profileImage: {
    width: 40,
    height: 40,
    tintColor: '#999',
  },

  userInfo: {
    justifyContent: 'center',
  },

  userName: {
    color: '#fff',
    fontSize: 24,
    fontWeight: '700',
  },

  userId: {
    color: '#aaa',
    fontSize: 15,
    marginTop: 3,
  },

  /* ================= HEADER RIGHT ================= */

  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  logoutTop: {
    color: '#ff453a',
    fontSize: 16,
    fontWeight: '600',
    marginRight: 16,
  },

  signInButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 16,
  },

  signInText: {
    color: '#fff',
    fontSize: 18,
  },

  arrow: {
    color: '#aaa',
    fontSize: 28,
    marginLeft: 4,
  },

  settingsButton: {
    width: 36,
    height: 36,

    alignItems: 'center',
    justifyContent: 'center',
  },

  settingsIcon: {
    color: '#ddd',
    fontSize: 25,
  },


  /* ================= ACCOUNT CARD ================= */

  accountCard: {
    backgroundColor: '#1c1c1c',

    borderRadius: 20,

    padding: 20,

    marginHorizontal: 20,
    marginBottom: 18,
  },

  accountTitle: {
    color: '#fff',
    fontSize: 21,
    fontWeight: '700',

    marginBottom: 8,
  },

  accountSubtitle: {
    color: '#999',
    fontSize: 14,

    lineHeight: 20,

    marginBottom: 18,
  },

  signInCardButton: {
    height: 50,

    backgroundColor: '#ff3b30',

    borderRadius: 12,

    alignItems: 'center',
    justifyContent: 'center',

    flexDirection: 'row',
  },

  signInCardText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
  },

  cardArrow: {
    color: '#fff',
    fontSize: 21,
    marginLeft: 8,
  },


  /* ================= TABS ================= */

  tabsWrapper: {
    marginBottom: 5,
  },

  tabsContainer: {
    paddingHorizontal: 20,
  },

  tab: {
    marginRight: 32,

    minWidth: 65,

    paddingBottom: 10,

    alignItems: 'center',
  },

  tabText: {
    color: '#888',
    fontSize: 19,
    fontWeight: '400',
  },

  selectedTabText: {
    color: '#fff',
  },

  tabUnderline: {
    height: 3,
    backgroundColor: '#fff',

    width: 42,

    borderRadius: 3,

    marginTop: 7,
  },


  /* ================= CONTENT ================= */

  contentContainer: {
    flex: 1,

    backgroundColor: '#1c1c1c',

    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,

    paddingTop: 12,

    marginTop: 0,
  },

  /* ================= EMPTY STATE ================= */

  emptyContainer: {
    flex: 1,

    alignItems: 'center',
    justifyContent: 'center',

    paddingBottom: 100,
  },

  emptyIcon: {
    fontSize: 70,
    marginBottom: 15,
    color: '#777',
  },

  emptyText: {
    color: '#aaa',
    fontSize: 22,
  },

  /* ================= LIKED REELS ================= */

  likedReelsContainer: {
    flex: 1,
  },

  likedReelsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 2,
  },

  likedReelCard: {
    width: '33.333%',
    aspectRatio: 0.68,
    padding: 2,
  },

  likedReelThumbnail: {
    width: '100%',
    height: '100%',
    borderRadius: 5,
    backgroundColor: '#333',
  },

  likedReelOverlay: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    right: 8,
  },

  likedReelLikes: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
    textShadowColor: '#000',
    textShadowRadius: 4,
  },


  /* ================= MY REELS ================= */

  myReelsContainer: {
    flex: 1,
  },

  myReelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },

  myReelVideo: {
    width: '42%',
    aspectRatio: 16 / 9,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#333',
  },

  myReelThumbnail: {
    width: '100%',
    height: '100%',
  },

  myReelInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingLeft: 12,
  },

  myReelTitleArea: {
    flex: 1,
  },

  myReelTitle: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
  },

  myReelViews: {
    color: '#999',
    fontSize: 12,
    marginTop: 6,
  },

  myReelMenu: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },

  myReelMenuText: {
    color: '#fff',
    fontSize: 25,
    fontWeight: 'bold',
  },

  ///// delete account button ///

  settingsContainer: {
    flex: 1,
    padding: 20,
  },

  settingsHeading: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 20,
  },

  deleteAccountButton: {
    backgroundColor: '#321b1b',
    borderWidth: 1,
    borderColor: '#ff453a',
    borderRadius: 12,
    padding: 16,
  },

  deleteAccountText: {
    color: '#ff453a',
    fontSize: 16,
    fontWeight: '700',
  },

  settingsDescription: {
    color: '#999',
    fontSize: 13,
    marginTop: 12,
  },

  historyCreator: {
  color: '#999',
  fontSize: 12,
  marginTop: 5,
},

});