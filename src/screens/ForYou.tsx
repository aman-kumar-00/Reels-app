import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
} from 'react';

import {
  Dimensions,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ListViewToken,
  Modal,
  TextInput,
  Platform,
  Keyboard,
  ActivityIndicator,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import Video from 'react-native-video';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  useFocusEffect,
  useRoute,
  useIsFocused,
} from '@react-navigation/native';

const {
  height: SCREEN_HEIGHT,
  width: SCREEN_WIDTH,
} = Dimensions.get('window');

import { BACKEND_URL } from '../config/api';

const ENABLE_VIDEO = true;

const getOptimizedVideoUrl = (videoUrl: string): string => {
  return videoUrl.replace(
    '/video/upload/',
    '/video/upload/q_auto:eco,w_720,c_scale/',
  );
};

type Reel = {
  _id: string;
  title: string;
  videoUrl: string;
  publicId: string;
  description?: string;
  likes: number;
  commentsCount?: number;
  views: number;
  createdAt: string;
  updatedAt: string;


  userId?: {
    _id: string;
    name?: string;
    email?: string;
  } | null;
};

type ReelsResponse = {
  success: boolean;
  count: number;
  data: Reel[];
  message?: string;
};

type LikeStatusResponse = {
  success: boolean;
  liked: boolean;
  message?: string;
};

type LikeResponse = {
  success: boolean;
  liked: boolean;
  likes: number;
  message?: string;
};

type CommentItem = {
  _id: string;
  text: string;
  createdAt: string;
  userId: {
    _id: string;
    name: string;
    reelsAppId?: number;
  };
};

type CommentsResponse = {
  success: boolean;
  count: number;
  data: CommentItem[];
  message?: string;
};

type CreateCommentResponse = {
  success: boolean;
  data: CommentItem;
  commentsCount: number;
  message?: string;
};

type DeleteCommentResponse = {
  success: boolean;
  commentsCount: number;
  message?: string;
};

const ForYou = () => {

  const insets = useSafeAreaInsets();
  const bottomSpace = 64 + Math.max(insets.bottom, 10);
  const reelHeight = SCREEN_HEIGHT - bottomSpace;

  const route = useRoute<any>();
  const isFocused = useIsFocused();

  const selectedReelId =
    route.params?.reelId;

  const flatListRef =
    useRef<FlatList<Reel>>(null);

  const [reels, setReels] = useState<Reel[]>(
    [],
  );

  const [activeIndex, setActiveIndex] =
    useState(0);

  const [isPlaying, setIsPlaying] =
    useState(true);


  // View tracking
  const viewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const countedViewsRef = useRef<Set<string>>(new Set());

  //save watch history tracking
  const savedHistoryRef = useRef<Set<string>>(new Set());

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState('');

  // like 

  const { token, user } = useAuth();

  const [likedReels, setLikedReels] = useState<
    Record<string, boolean>
  >({});

  const [likingReels, setLikingReels] = useState<
    Record<string, boolean>
  >({});

  // Comments panel state
  const [commentsVisible, setCommentsVisible] = useState(false);
  const [commentKeyboardHeight, setCommentKeyboardHeight] = useState(0);
  const [commentsModalHeight, setCommentsModalHeight] = useState(0);
  const commentsModalFullHeight = useRef(0);
  const [selectedCommentReel, setSelectedCommentReel] = useState<Reel | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const [commentsError, setCommentsError] = useState('');

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSubscription = Keyboard.addListener(showEvent, event => {
      setCommentKeyboardHeight(event.endCoordinates.height);
    });
    const hideSubscription = Keyboard.addListener(hideEvent, () => {
      setCommentKeyboardHeight(0);
    });

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);


  // Store each reel's orientation after its video metadata loads.
  const [videoOrientations, setVideoOrientations] = useState<
    Record<string, 'portrait' | 'landscape'>
  >({});

  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 50,
  }).current;

  // ==========================================
  // FETCH REELS
  // ==========================================

  useFocusEffect(
    useCallback(() => {
      const fetchReels = async () => {
        try {
          setLoading(true);
          setError('');

          console.log(
            'Fetching latest reels...',
          );

          const response = await fetch(
            `${BACKEND_URL}/api/reels`,
          );

          if (!response.ok) {
            throw new Error(
              `Failed to fetch reels: ${response.status}`,
            );
          }

          const result =
            (await response.json()) as ReelsResponse;

          console.log(
            'LATEST REELS:',
            result,
          );

          if (!result.success) {
            throw new Error(
              result.message ||
              'Failed to fetch reels',
            );
          }

          setReels(result.data || []);

          await fetchLikeStatuses(result.data || []);

          // If we opened For You normally,
          // start from the first reel.
          if (!selectedReelId) {
            setActiveIndex(0);
            setIsPlaying(true);
          }
        } catch (err) {
          console.error(
            'FETCH REELS ERROR:',
            err,
          );

          setError(
            `Failed to load reels:\n${String(
              err,
            )}`,
          );
        } finally {
          setLoading(false);
        }
      };

      fetchReels();
    }, [selectedReelId, token]),
  );

  // ==========================================
  // OPEN SELECTED REEL
  // ==========================================

  useEffect(() => {
    if (
      reels.length === 0 ||
      !selectedReelId
    ) {
      return;
    }

    const selectedIndex = reels.findIndex(
      reel =>
        reel._id === selectedReelId,
    );

    if (selectedIndex === -1) {
      console.log(
        'Selected reel not found:',
        selectedReelId,
      );
      return;
    }

    console.log(
      'OPENING REEL:',
      selectedReelId,
      'INDEX:',
      selectedIndex,
    );

    setActiveIndex(selectedIndex);
    setIsPlaying(true);

    // Wait for FlatList to render the data
    const timer = setTimeout(() => {
      flatListRef.current?.scrollToIndex({
        index: selectedIndex,
        animated: false,
      });
    }, 100);

    return () => {
      clearTimeout(timer);
    };
  }, [reels, selectedReelId]);

  // ==========================================
  // VIEWABILITY
  // ==========================================

  const onViewableItemsChanged = useRef(
    ({
      viewableItems,
    }: {
      viewableItems: ListViewToken[];
    }) => {
      const visibleItem =
        viewableItems.find(
          item => item.isViewable,
        );

      if (
        visibleItem?.index !== null &&
        visibleItem?.index !== undefined
      ) {
        console.log(
          'ACTIVE REEL:',
          visibleItem.index,
        );

        setActiveIndex(
          visibleItem.index,
        );

        // Automatically play new reel
        setIsPlaying(true);
      }
    },
  ).current;


  // ==========================================
  // COUNT REEL VIEW AFTER 3 SECONDS
  // ==========================================

  const countReelView = async (reelId: string) => {
    try {
      const response = await fetch(
        `${BACKEND_URL}/api/reels/${reelId}/view`,
        {
          method: 'POST',
        },
      );


      const result = (await response.json()) as {
        success: boolean;
        views: number;
        message?: string;
      };


      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to count view');
      }

      console.log('VIEW COUNT UPDATED:', reelId, result.views);

      setReels(previous =>
        previous.map(reel =>
          reel._id === reelId
            ? { ...reel, views: result.views }
            : reel,
        ),
      );
    } catch (error) {
      console.error('COUNT VIEW ERROR:', error);
    }
  };




  const saveWatchHistory = async (reelId: string) => {
    if (!token || savedHistoryRef.current.has(reelId)) {
      return;
    }

    // Prevent duplicate requests
    savedHistoryRef.current.add(reelId);

    try {
      const response = await fetch(
        `${BACKEND_URL}/api/reels/${reelId}/history`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const result = (await response.json()) as {
        success: boolean;
        message?: string;
      };

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || 'Failed to save watch history',
        );
      }

      console.log('WATCH HISTORY SAVED:', reelId);
    } catch (error) {
      // Allow retry if the request fails
      savedHistoryRef.current.delete(reelId);

      console.error('SAVE WATCH HISTORY ERROR:', error);
    }
  };
  // timer effect to count view after 3 seconds of visibility

  useEffect(() => {
    const activeReel = reels[activeIndex];

    if (!activeReel || !isPlaying || !isFocused || commentsVisible) {
      if (viewTimerRef.current) {
        clearTimeout(viewTimerRef.current);
        viewTimerRef.current = null;
      }
      return;
    }

    const reelId = activeReel._id;

    if (countedViewsRef.current.has(reelId)) {
      return;
    }

    viewTimerRef.current = setTimeout(() => {
      countedViewsRef.current.add(reelId);

      // Public view counter (guests and logged-in users)
      countReelView(reelId);

      // Personal watch history (logged-in users only)
      if (token) {
        saveWatchHistory(reelId);
      }

      viewTimerRef.current = null;
    }, 3000);

    return () => {
      if (viewTimerRef.current) {
        clearTimeout(viewTimerRef.current);
        viewTimerRef.current = null;
      }
    };
  }, [activeIndex, isPlaying, isFocused, reels, commentsVisible, token]);



  //==========================================
  //USER  LIKE STATUS
  //==========================================


  const fetchLikeStatuses = async (reelList: Reel[]) => {
    if (!token) {
      setLikedReels({});
      return;
    }

    try {
      const results = await Promise.all(
        reelList.map(async reel => {
          const response = await fetch(
            `${BACKEND_URL}/api/reels/${reel._id}/like`,
            {
              method: 'GET',
              headers: {
                Authorization: `Bearer ${token}`,
              },
            },
          );

          if (!response.ok) {
            throw new Error('Failed to fetch like status');
          }

          const result =
            (await response.json()) as LikeStatusResponse;

          return [reel._id, result.liked] as const;
        }),
      );

      setLikedReels(
        Object.fromEntries(results),
      );
    } catch (error) {
      console.error('FETCH LIKE STATUS ERROR:', error);
    }
  };

  //==========================================
  //LIKE / UNLIKE REEL
  //==========================================

  const handleLike = async (reelId: string) => {
    if (!token || likingReels[reelId]) {
      return;
    }

    try {
      setLikingReels(previous => ({
        ...previous,
        [reelId]: true,
      }));

      const response = await fetch(
        `${BACKEND_URL}/api/reels/${reelId}/like`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const result =
        (await response.json()) as LikeResponse;

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || 'Failed to update like',
        );
      }

      setLikedReels(previous => ({
        ...previous,
        [reelId]: result.liked,
      }));

      setReels(previous =>
        previous.map(reel =>
          reel._id === reelId
            ? { ...reel, likes: result.likes }
            : reel,
        ),
      );
    } catch (error) {
      console.error('LIKE ERROR:', error);
    } finally {
      setLikingReels(previous => ({
        ...previous,
        [reelId]: false,
      }));
    }
  };



  // ==========================================
  // COMMENTS
  // ==========================================

  const openComments = async (reel: Reel) => {
    setSelectedCommentReel(reel);
    setCommentsVisible(true);
    setIsPlaying(false);
    setComments([]);
    setCommentText('');
    setCommentsError('');
    setCommentsLoading(true);

    try {
      const response = await fetch(
        `${BACKEND_URL}/api/reels/${reel._id}/comments`,
      );
      const result = (await response.json()) as CommentsResponse;

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to load comments');
      }

      setComments(result.data || []);
      setReels(previous =>
        previous.map(item =>
          item._id === reel._id
            ? { ...item, commentsCount: result.count }
            : item,
        ),
      );
      setSelectedCommentReel(previous =>
        previous && previous._id === reel._id
          ? { ...previous, commentsCount: result.count }
          : previous,
      );
    } catch (err) {
      console.error('FETCH COMMENTS ERROR:', err);
      setCommentsError(err instanceof Error ? err.message : 'Failed to load comments');
    } finally {
      setCommentsLoading(false);
    }
  };

  const closeComments = () => {
    setCommentsVisible(false);
    setSelectedCommentReel(null);
    setIsPlaying(true);
  };

  const submitComment = async () => {
    const text = commentText.trim();
    if (!selectedCommentReel || !token || !text || commentSubmitting) {
      return;
    }

    try {
      setCommentSubmitting(true);
      setCommentsError('');

      const response = await fetch(
        `${BACKEND_URL}/api/reels/${selectedCommentReel._id}/comments`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ text }),
        },
      );

      const result = (await response.json()) as CreateCommentResponse;
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to post comment');
      }

      setComments(previous => [result.data, ...previous]);
      setReels(previous =>
        previous.map(reel =>
          reel._id === selectedCommentReel._id
            ? { ...reel, commentsCount: result.commentsCount }
            : reel,
        ),
      );
      setSelectedCommentReel(previous =>
        previous
          ? { ...previous, commentsCount: result.commentsCount }
          : previous,
      );
      setCommentText('');
    } catch (err) {
      console.error('POST COMMENT ERROR:', err);
      setCommentsError(err instanceof Error ? err.message : 'Failed to post comment');
    } finally {
      setCommentSubmitting(false);
    }
  };

  const deleteComment = async (comment: CommentItem) => {
    if (!selectedCommentReel || !token || deletingCommentId) {
      return;
    }

    try {
      setDeletingCommentId(comment._id);
      setCommentsError('');

      const response = await fetch(
        `${BACKEND_URL}/api/reels/${selectedCommentReel._id}/comments/${comment._id}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const result = (await response.json()) as DeleteCommentResponse;

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to delete comment');
      }

      setComments(previous =>
        previous.filter(item => item._id !== comment._id),
      );

      setReels(previous =>
        previous.map(reel =>
          reel._id === selectedCommentReel._id
            ? { ...reel, commentsCount: result.commentsCount }
            : reel,
        ),
      );

      setSelectedCommentReel(previous =>
        previous
          ? { ...previous, commentsCount: result.commentsCount }
          : previous,
      );
    } catch (err) {
      console.error('DELETE COMMENT ERROR:', err);
      setCommentsError(
        err instanceof Error ? err.message : 'Failed to delete comment',
      );
    } finally {
      setDeletingCommentId(null);
    }
  };

  // ==========================================
  // RENDER REEL
  // ==========================================

  const renderReel = ({
    item,
    index,

  }: {
    item: Reel;
    index: number;
  }) => {
    const isActive =
      index === activeIndex;

    const optimizedUrl = getOptimizedVideoUrl(
      item.videoUrl,
    );

    console.log(
      'OPTIMIZED VIDEO URL:',
      optimizedUrl,
    );

    return (
      <View style={[styles.reel, { height: reelHeight }]}>

        {/* Only mount active video */}
        {isActive && ENABLE_VIDEO && (
          <Video
            source={{
              uri: getOptimizedVideoUrl(item.videoUrl),
            }}
            style={styles.video}
            resizeMode={
              videoOrientations[item._id] === 'landscape'
                ? 'contain'
                : 'cover'
            }
            repeat={true}
            paused={!isPlaying || !isFocused}
            muted={false}
            useTextureView={true}
            onLoad={data => {
              const { width, height } = data.naturalSize;

              const orientation =
                width > height ? 'landscape' : 'portrait';

              setVideoOrientations(previous => ({
                ...previous,
                [item._id]: orientation,
              }));

              console.log(
                'VIDEO LOADED:',
                item._id,
                'DIMENSIONS:',
                width,
                'x',
                height,
                'ORIENTATION:',
                orientation,
              );
            }}
            onError={videoError => {
              console.log(
                'VIDEO ERROR:',
                item._id,
                videoError,
              );
            }}
            onEnd={() => {
              console.log(
                'VIDEO ENDED:',
                item._id,
              );
            }}
          />
        )}

        {/* Dark overlay */}
        <View
          pointerEvents="none"
          style={styles.overlay}
        />

        {/* Video tap area */}
        {isActive && (
          <TouchableOpacity
            activeOpacity={1}
            style={styles.videoTouchArea}
            onPress={() => {
              console.log(
                'VIDEO TAP',
              );

              setIsPlaying(
                previous => {
                  console.log(
                    'PLAY STATE:',
                    !previous,
                  );

                  return !previous;
                },
              );
            }}
          />
        )}

        {/* Play button */}
        {isActive &&
          !isPlaying && (
            <View
              pointerEvents="none"
              style={styles.playButton}>
              <Text
                style={styles.playIcon}>
                ▶
              </Text>
            </View>
          )}

        {/* Right side actions */}
        <View style={styles.actions}>

          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => handleLike(item._id)}
            disabled={!!likingReels[item._id]}
          >
            <Text
              style={[
                styles.action,
                likedReels[item._id] && styles.likedAction,
              ]}
            >
              {likedReels[item._id] ? '♥' : '♡'}
            </Text>

            <Text style={styles.actionText}>
              {item.likes}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => openComments(item)}
          >
            <Text style={styles.action}>💬</Text>
            <Text style={styles.actionText}>{item.commentsCount ?? 0}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionButton}>
            <Text style={styles.action}>
              ↗
            </Text>

            <Text
              style={styles.actionText}>
              Share
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionButton}>
            <Text style={styles.action}>
              ⋮
            </Text>
          </TouchableOpacity>

        </View>

        {/* Reel information */}
        {/* Reel information */}
        <View style={styles.info}>
          <Text style={styles.username}>
            {item.userId?.name?.trim() ||
              item.userId?.email?.split('@')[0] ||
              'Unknown user'}
          </Text>

          <Text style={styles.caption}>
            {item.title}
          </Text>

          {!!item.description?.trim() && (
            <Text style={styles.caption}>
              {item.description}
            </Text>
          )}

          <Text style={styles.audio}>
            🎵 Original audio
          </Text>
        </View>

      </View>
    );
  };

  // ==========================================
  // LOADING
  // ==========================================

  if (loading) {
    return (
      <View
        style={
          styles.centerContainer
        }>
        <Text
          style={
            styles.centerText
          }>
          Loading reels...
        </Text>
      </View>
    );
  }

  // ==========================================
  // ERROR
  // ==========================================

  if (error) {
    return (
      <View
        style={
          styles.centerContainer
        }>
        <Text
          style={
            styles.errorText
          }>
          {error}
        </Text>
      </View>
    );
  }

  // ==========================================
  // NO REELS
  // ==========================================

  if (reels.length === 0) {
    return (
      <View
        style={
          styles.centerContainer
        }>
        <Text
          style={
            styles.centerText
          }>
          No reels available.
        </Text>
      </View>
    );
  }

  // ==========================================
  // REELS FEED
  // ==========================================

  const modalResizedForKeyboard =
    commentKeyboardHeight > 0 &&
    commentsModalFullHeight.current > commentsModalHeight + 30;
  const commentKeyboardOffset =
    commentKeyboardHeight > 0
      ? (modalResizedForKeyboard ? 48 : commentKeyboardHeight + 48)
      : 0;
  const commentsAvailableHeight = Math.max(
    0,
    commentsModalHeight - commentKeyboardOffset,
  );
  const commentsKeyboardSheetHeight = Math.max(
    0,
    Math.min(commentsAvailableHeight * 0.88, commentsModalHeight * 0.68),
  );

  return (
    <View style={styles.container}>

      <FlatList
        ref={flatListRef}
        data={reels}
        renderItem={renderReel}
        keyExtractor={item => item._id}

        pagingEnabled
        showsVerticalScrollIndicator={false}
        decelerationRate="fast"

        onViewableItemsChanged={
          onViewableItemsChanged
        }

        viewabilityConfig={
          viewabilityConfig
        }

        // Memory optimization
        initialNumToRender={1}
        maxToRenderPerBatch={1}
        windowSize={3}

        // Keep false for native video
        removeClippedSubviews={false}

        getItemLayout={(_, index) => ({
          length: reelHeight,
          offset: reelHeight * index, index
        })}

        onScrollToIndexFailed={info => {
          console.log(
            'SCROLL TO INDEX FAILED:',
            info,
          );

          setTimeout(() => {
            flatListRef.current?.scrollToIndex(
              {
                index: info.index,
                animated: false,
              },
            );
          }, 300);
        }}
      />

      <Modal
        visible={commentsVisible}
        transparent
        animationType="slide"
        onRequestClose={closeComments}
      >
        <View
          style={styles.modalBackdrop}
          onLayout={event => {
            const height = event.nativeEvent.layout.height;
            setCommentsModalHeight(height);
            if (commentKeyboardHeight === 0) {
              commentsModalFullHeight.current = height;
            }
          }}
        >
          <View
            style={[
              styles.commentsSheet,
              {
                height:
                  commentKeyboardHeight > 0
                    ? commentsKeyboardSheetHeight
                    : '68%',
                maxHeight:
                  commentKeyboardHeight > 0
                    ? commentsAvailableHeight
                    : '90%',
                marginBottom: commentKeyboardOffset,
                paddingBottom:
                  commentKeyboardHeight > 0 ? 12 : Math.max(insets.bottom, 12),
              },
            ]}
          >
            <View style={styles.commentsHeader}>
              <Text style={styles.commentsTitle}>Comments</Text>
              <TouchableOpacity onPress={closeComments} hitSlop={10}>
                <Text style={styles.closeComments}>✕</Text>
              </TouchableOpacity>
            </View>

            {commentsLoading ? (
              <View style={styles.commentsMessage}>
                <ActivityIndicator size="large" color="#fff" />
                <Text style={styles.commentsHint}>Loading comments...</Text>
              </View>
            ) : commentsError && comments.length === 0 ? (
              <View style={styles.commentsMessage}>
                <Text style={styles.commentsError}>{commentsError}</Text>
              </View>
            ) : comments.length === 0 ? (
              <View style={styles.commentsMessage}>
                <Text style={styles.commentsEmpty}>No comments yet</Text>
                <Text style={styles.commentsHint}>Be the first to comment.</Text>
              </View>
            ) : (
              <FlatList
                style={styles.commentsListViewport}
                data={comments}
                keyExtractor={comment => comment._id}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.commentsList}
                renderItem={({ item: comment }) => (
                  <View style={styles.commentRow}>
                    <View style={styles.commentAvatar}>
                      <Text style={styles.commentAvatarText}>
                        {(comment.userId?.name || 'U').charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.commentBody}>
                      <Text style={styles.commentAuthor}>
                        {comment.userId?.name || 'User'}
                      </Text>
                      <Text style={styles.commentContent}>{comment.text}</Text>
                      {user?.id === comment.userId?._id && (
                        <TouchableOpacity
                          onPress={() => deleteComment(comment)}
                          disabled={deletingCommentId === comment._id}
                          style={styles.deleteCommentButton}
                          hitSlop={8}
                        >
                          {deletingCommentId === comment._id ? (
                            <ActivityIndicator size="small" color="#ff7777" />
                          ) : (
                            <Text style={styles.deleteCommentText}>Delete</Text>
                          )}
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                )}
              />
            )}

            {commentsError && comments.length > 0 && (
              <Text style={styles.commentsErrorInline}>{commentsError}</Text>
            )}

            <View style={styles.commentComposer}>
              <TextInput
                value={commentText}
                onChangeText={setCommentText}
                placeholder={token ? 'Add a comment...' : 'Log in to comment'}
                placeholderTextColor="#888"
                style={styles.commentInput}
                multiline
                maxLength={1000}
                editable={!!token && !commentSubmitting}
              />
              <TouchableOpacity
                onPress={submitComment}
                disabled={!token || !commentText.trim() || commentSubmitting}
                style={[
                  styles.postCommentButton,
                  (!token || !commentText.trim() || commentSubmitting) &&
                  styles.postCommentDisabled,
                ]}
              >
                {commentSubmitting ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.postCommentText}>Post</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </View>
  );
};

export default ForYou;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },

  centerContainer: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  centerText: {
    color: '#fff',
    fontSize: 18,
    textAlign: 'center',
  },

  errorText: {
    color: '#ff4444',
    fontSize: 14,
    textAlign: 'center',
  },

  reel: {
    height: SCREEN_HEIGHT,
    width: SCREEN_WIDTH,
    backgroundColor: '#000',
    position: 'relative',
  },

  video: {
    position: 'absolute',
    backgroundColor: '#000',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },

  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor:
      'rgba(0,0,0,0.15)',
  },

  playButton: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 70,
    height: 70,
    marginLeft: -35,
    marginTop: -35,
    borderRadius: 35,
    backgroundColor:
      'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  playIcon: {
    color: '#fff',
    fontSize: 30,
    marginLeft: 4,
  },

  actions: {
    position: 'absolute',
    right: 15,
    bottom: 150,
    alignItems: 'center',
    zIndex: 20,
  },

  actionButton: {
    alignItems: 'center',
    marginBottom: 22,
  },

  action: {
    fontSize: 32,
    color: '#fff',
  },

  likedAction: {
    color: '#FF3040',
  },

  actionText: {
    fontSize: 11,
    color: '#fff',
    marginTop: 3,
  },

  info: {
    position: 'absolute',
    left: 15,
    right: 90,
    bottom: 40,
  },

  username: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 8,
  },

  caption: {
    color: '#fff',
    fontSize: 14,
    marginBottom: 8,
  },

  audio: {
    color: '#fff',
    fontSize: 13,
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  commentsSheet: {
    height: '68%',
    maxHeight: '90%',
    flexDirection: 'column',
    backgroundColor: '#171717',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
  },
  commentsHeader: {
    height: 54,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#444',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  commentsTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
  closeComments: { color: '#fff', fontSize: 20 },
  commentsMessage: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  commentsHint: { color: '#aaa', marginTop: 8, fontSize: 13 },
  commentsEmpty: { color: '#fff', fontSize: 16, fontWeight: '600' },
  commentsError: { color: '#ff7777', textAlign: 'center' },
  commentsErrorInline: { color: '#ff7777', paddingHorizontal: 16, paddingBottom: 6, fontSize: 12 },
  commentsListViewport: { flex: 1 },
  commentsList: { paddingHorizontal: 16, paddingVertical: 12 },
  commentRow: { flexDirection: 'row', marginBottom: 18 },
  commentAvatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#444', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  commentAvatarText: { color: '#fff', fontWeight: '700' },
  commentBody: { flex: 1 },
  deleteCommentButton: { alignSelf: 'flex-start', marginTop: 7, paddingVertical: 2 },
  deleteCommentText: { color: '#ff7777', fontSize: 12, fontWeight: '600' },
  commentAuthor: { color: '#fff', fontWeight: '700', fontSize: 13, marginBottom: 4 },
  commentContent: { color: '#eee', fontSize: 14, lineHeight: 20 },
  commentComposer: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#444' },
  commentInput: { flex: 1, maxHeight: 90, minHeight: 42, backgroundColor: '#292929', color: '#fff', borderRadius: 20, paddingHorizontal: 15, paddingVertical: 10, fontSize: 14 },
  postCommentButton: { marginLeft: 10, minWidth: 52, height: 42, borderRadius: 21, backgroundColor: '#2878ff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  postCommentDisabled: { opacity: 0.45 },
  postCommentText: { color: '#fff', fontWeight: '700' },

  videoTouchArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
  },
});
