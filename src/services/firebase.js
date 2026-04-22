import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { 
  getFirestore, doc, setDoc, getDocs, collection, 
  query, where, onSnapshot, orderBy, addDoc, serverTimestamp 
} from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "dummy-api-key",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "dummy-auth-domain.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "dummy-project-id",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "dummy-project-id.appspot.com",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "123456789",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:123456789:web:abcdef",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

export const loginAnonymously = async () => {
  try {
    const userCredential = await signInAnonymously(auth);
    return userCredential.user;
  } catch (error) {
    console.error("Firebase Anonymous Auth Error:", error);
    if (error.code === 'auth/invalid-api-key') {
      console.warn("Using mock Firebase user because API keys are not set.");
      return { uid: 'mock_uid_' + Math.random().toString(36).substr(2, 9) };
    }
    throw error;
  }
};

// User Profiles
export const saveUserProfile = async (uid, name, irisCode) => {
  if (uid.startsWith('mock')) return; // skip for mock users
  try {
    await setDoc(doc(db, "users", uid), {
      uid,
      name,
      irisCode,
      isOnline: true,
      updatedAt: serverTimestamp()
    }, { merge: true });
  } catch (error) {
    console.error("Failed to save profile:", error);
  }
};

export const fetchUsers = async (currentUid) => {
  if (currentUid?.startsWith('mock')) return [];
  try {
    const q = query(collection(db, "users"), where("uid", "!=", currentUid));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => doc.data());
  } catch (error) {
    console.error("Failed to fetch users:", error);
    return [];
  }
};

// Chat System
export const sendVoiceMessage = async (senderId, receiverId, audioBlob) => {
  if (senderId.startsWith('mock')) return;
  try {
    const storageRef = ref(storage, `chats/${senderId}_to_${receiverId}_${Date.now()}.webm`);
    const snapshot = await uploadBytes(storageRef, audioBlob);
    const audioUrl = await getDownloadURL(snapshot.ref);

    await addDoc(collection(db, "messages"), {
      senderId,
      receiverId,
      audioUrl,
      isRead: false,
      timestamp: serverTimestamp()
    });
  } catch (error) {
    console.error("Failed to send message:", error);
  }
};

export const subscribeToMessages = (userId, callback) => {
  if (!userId || userId.startsWith('mock')) return () => {};
  
  const q = query(
    collection(db, "messages"),
    where("receiverId", "==", userId),
    orderBy("timestamp", "desc")
  );

  return onSnapshot(q, (snapshot) => {
    const messages = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    callback(messages);
  });
};

export const markMessageRead = async (messageId) => {
  try {
    await setDoc(doc(db, "messages", messageId), { isRead: true }, { merge: true });
  } catch (error) {
    console.error("Failed to mark message read", error);
  }
}

// Gallery System
export const saveToGallery = async (userId, base64Image, description) => {
  if (userId.startsWith('mock')) return;
  try {
    const response = await fetch(`data:image/jpeg;base64,${base64Image}`);
    const blob = await response.blob();
    const storageRef = ref(storage, `gallery/${userId}_${Date.now()}.jpg`);
    const snapshot = await uploadBytes(storageRef, blob);
    const imageUrl = await getDownloadURL(snapshot.ref);

    await addDoc(collection(db, "gallery"), {
      ownerId: userId,
      description,
      imageUrl,
      timestamp: serverTimestamp()
    });
  } catch (error) {
    console.error("Failed to save to gallery:", error);
  }
};

export const subscribeToGallery = (userId, callback) => {
  if (!userId || userId.startsWith('mock')) return () => {};

  const q = query(
    collection(db, "gallery"),
    where("ownerId", "==", userId),
    orderBy("timestamp", "desc")
  );

  return onSnapshot(q, (snapshot) => {
    const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    callback(items);
  });
};
