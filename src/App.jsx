import React, { useState, useEffect } from 'react';
import { 
  Mic, Camera, MessageCircle, Image as ImageIcon, 
  Settings, Moon, Sun, Play, Square, ScanEye, Radio, User, Volume2, ArrowLeft, CheckCircle2
} from 'lucide-react';

import { 
  loginAnonymously, saveUserProfile, fetchUsers, 
  sendVoiceMessage, subscribeToMessages, markMessageRead,
  saveToGallery, subscribeToGallery 
} from './services/firebase';
import { gemini } from './services/gemini';
import { useSpeech } from './hooks/useSpeech';
import { useCamera } from './hooks/useCamera';
import { useAudioRecorder } from './hooks/useAudioRecorder';

const App = () => {
  // App Navigation States
  const [appState, setAppState] = useState('splash');
  const [darkMode, setDarkMode] = useState(true); 
  
  // User Profile State
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [userName, setUserName] = useState("Alex Doe");
  const [userCode, setUserCode] = useState("8842");

  // Main UI States
  const [activeTab, setActiveTab] = useState('voice');
  const [statusText, setStatusText] = useState("Double tap anywhere to speak");
  
  // Hooks & Features
  const { listen, stop: stopSpeech, isListening } = useSpeech();
  const { captureImage } = useCamera();
  const { isRecording, startRecording, stopRecording } = useAudioRecorder();

  // Database States
  const [usersList, setUsersList] = useState([]);
  const [messages, setMessages] = useState([]);
  const [activeChatUser, setActiveChatUser] = useState(null);

  const [scanState, setScanState] = useState('idle'); 
  const [scanResult, setScanResult] = useState("");
  
  const [galleryItems, setGalleryItems] = useState([]);
  const [galleryIndex, setGalleryIndex] = useState(0);

  // Helper to play TTS
  const playAudio = async (text) => {
    try {
      const blob = await gemini.generateSpeech(text);
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.play();
      audio.onended = () => URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Failed to play audio:", error);
    }
  };

  // --- INITIALIZATION & ONBOARDING LOGIC ---
  useEffect(() => {
    const hasOnboarded = localStorage.getItem('iris_onboarded');
    
    const timer = setTimeout(() => {
      if (hasOnboarded) {
        setAppState('main');
        // Silent re-login if needed
        loginAnonymously().then(u => setFirebaseUser(u)).catch(console.error);
        setUserName(localStorage.getItem('iris_name') || "Alex Doe");
        setUserCode(localStorage.getItem('iris_code') || "8842");
      } else {
        setAppState('permissions');
      }
    }, 3000);
    
    return () => clearTimeout(timer);
  }, []);

  // Subscribe to Firebase data once onboarded
  useEffect(() => {
    if (appState === 'main' && firebaseUser) {
      fetchUsers(firebaseUser.uid).then(setUsersList);

      const unsubMsgs = subscribeToMessages(firebaseUser.uid, (msgs) => {
        setMessages(msgs);
        // Play haptic or sound if there's a new unread message
        const hasUnread = msgs.some(m => !m.isRead);
        if (hasUnread && navigator.vibrate) navigator.vibrate([200, 100, 200]);
      });

      const unsubGal = subscribeToGallery(firebaseUser.uid, (items) => {
        setGalleryItems(items);
        setGalleryIndex(0); // reset to newest
      });

      return () => {
        unsubMsgs();
        unsubGal();
      };
    }
  }, [appState, firebaseUser]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.code === 'Space') {
        if (appState === 'permissions') acceptPermissions();
        if (appState === 'setup_name') startNameCapture();
        if (appState === 'setup_code') finishSetup();
        if (appState === 'main' && activeTab === 'voice') handleVoiceTap();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [appState, activeTab, isListening]);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  // --- ONBOARDING FUNCTIONS ---
  const acceptPermissions = async () => {
    setStatusText("Authenticating...");
    try {
      const user = await loginAnonymously();
      setFirebaseUser(user);
      setStatusText("Permissions Granted...");
      setTimeout(() => {
        setAppState('setup_name');
        setStatusText("Double tap to speak");
      }, 1000);
    } catch (e) {
      setStatusText("Network error. Try again.");
    }
  };

  const startNameCapture = async () => {
    if (isListening) return;
    setStatusText("Listening...");
    try {
      const transcript = await listen();
      const name = transcript.replace(/[^a-zA-Z ]/g, "").trim().split(" ")[0] || "User";
      setStatusText(`I heard '${name}'.`);
      setUserName(name);
      
      const code = Math.floor(1000 + Math.random() * 9000).toString();
      setUserCode(code);
      
      setTimeout(() => {
        setAppState('setup_code');
        setStatusText("Double tap to finish");
      }, 2000);
    } catch (e) {
      setStatusText("Didn't catch that. Double tap to try again.");
    }
  };

  const finishSetup = async () => {
    localStorage.setItem('iris_onboarded', 'true');
    localStorage.setItem('iris_name', userName);
    localStorage.setItem('iris_code', userCode);
    
    if (firebaseUser) {
      await saveUserProfile(firebaseUser.uid, userName, userCode);
    }

    setAppState('main');
    setStatusText("Double tap anywhere to speak");
  };

  // --- APP ACTIONS ---
  const handleVoiceTap = async () => {
    if (isListening) {
      stopSpeech();
      return;
    }
    try {
      setStatusText("Listening...");
      const transcript = await listen();
      setStatusText(`"${transcript}"`);
      
      const answer = await gemini.askQuestion(transcript);
      setStatusText("Answering...");
      
      await playAudio(answer);
      setStatusText("Double tap anywhere to speak");
    } catch (e) {
      setStatusText("I didn't catch that. Double tap to try again.");
    }
  };

  const handleScan = async () => {
    if (scanState !== 'idle') return;
    setScanState('capturing');
    try {
      const base64Image = await captureImage();
      setScanState('analyzing');
      
      const description = await gemini.analyzeImage(base64Image);
      setScanResult(description);
      setScanState('result');
      
      if (firebaseUser) {
        saveToGallery(firebaseUser.uid, base64Image, description);
      }
      playAudio(description);
    } catch (e) {
      console.error(e);
      setScanResult("Sorry, I couldn't scan that.");
      setScanState('result');
      playAudio("Sorry, I couldn't scan that.");
    }
  };

  const handleSendVoiceMessage = async () => {
    const audioBlob = await stopRecording();
    if (audioBlob && firebaseUser && activeChatUser) {
      await sendVoiceMessage(firebaseUser.uid, activeChatUser.uid, audioBlob);
      if (navigator.vibrate) navigator.vibrate(100);
    }
  };

  const playLatestMessage = (senderId) => {
    const latestMsg = messages.find(m => m.senderId === senderId);
    if (latestMsg) {
      const audio = new Audio(latestMsg.audioUrl);
      audio.play();
      if (!latestMsg.isRead) markMessageRead(latestMsg.id);
    }
  };

  // --- COMPONENT RENDERING ---
  return (
    <div className={`min-h-screen w-full flex items-center justify-center bg-gray-100 dark:bg-gray-950 p-4 transition-colors duration-500 ease-in-out ${darkMode ? 'dark' : ''}`}>
      
      <div className="w-[380px] h-[800px] max-w-full max-h-[100vh] bg-gradient-to-br from-white to-purple-50 dark:from-gray-900 dark:to-purple-950 shadow-2xl overflow-hidden flex flex-col relative border-8 border-gray-300 dark:border-gray-800 transition-all duration-700 ease-in-out rounded-none">
        
        {/* STATE 1: SPLASH */}
        {appState === 'splash' && (
          <div className="absolute inset-0 bg-gray-900 flex flex-col items-center justify-center z-50 animate-in fade-in duration-1000">
            <div className="relative w-48 h-48 flex items-center justify-center">
              <div className="absolute inset-0 border-2 border-indigo-500 rounded-full animate-ping opacity-30" style={{ animationDuration: '2s' }}></div>
              <div className="absolute inset-8 border-2 border-purple-500 rounded-full animate-ping opacity-50 delay-300" style={{ animationDuration: '2s' }}></div>
              <div className="w-24 h-24 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-full flex items-center justify-center shadow-[0_0_50px_rgba(168,85,247,0.5)]">
                <Radio className="text-white animate-pulse" size={48} />
              </div>
            </div>
            <h1 className="text-5xl font-black text-white mt-8 tracking-widest uppercase">Iris</h1>
            <p className="text-purple-300 mt-4 font-medium tracking-widest text-sm uppercase">Vision through Voice</p>
          </div>
        )}

        {/* STATE 2: PERMISSIONS */}
        {appState === 'permissions' && (
          <div 
            className="absolute inset-0 bg-gray-900 flex flex-col z-40 p-6 text-white cursor-pointer select-none animate-in fade-in slide-in-from-bottom-10 duration-700"
            onDoubleClick={acceptPermissions}
          >
            <div className="flex-1 flex flex-col justify-center items-center text-center mt-10">
              <div className="flex gap-4 mb-8">
                <div className="w-20 h-20 bg-purple-900/50 rounded-full flex items-center justify-center">
                  <Mic size={40} className="text-purple-400" />
                </div>
                <div className="w-20 h-20 bg-indigo-900/50 rounded-full flex items-center justify-center">
                  <Camera size={40} className="text-indigo-400" />
                </div>
              </div>
              <h2 className="text-3xl font-bold mb-6 leading-tight">Welcome to Iris</h2>
              <p className="text-gray-300 text-lg leading-relaxed mb-12">
                To help you see the world, Iris needs access to your <strong className="text-white">Microphone</strong> and <strong className="text-white">Camera</strong>.
              </p>
              <div className="w-full bg-gray-800 border-2 border-purple-500/50 rounded-3xl p-6 flex flex-col gap-6 shadow-2xl">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-gray-700 rounded-full flex items-center justify-center flex-shrink-0">
                    <span className="font-bold">x2</span>
                  </div>
                  <p className="text-left font-semibold">Double tap anywhere</p>
                </div>
              </div>
            </div>
            <p className="text-center text-gray-500 font-bold uppercase tracking-widest text-xs pb-4">
              {statusText.includes("Authenticating") || statusText.includes("Granted") ? <span className="text-green-400 animate-pulse">{statusText}</span> : "Awaiting Input..."}
            </p>
          </div>
        )}

        {/* STATE 3: SETUP NAME */}
        {appState === 'setup_name' && (
          <div 
            className="absolute inset-0 bg-gray-900 flex flex-col z-40 p-6 text-white cursor-pointer select-none animate-in fade-in slide-in-from-right-8 duration-500"
            onDoubleClick={startNameCapture}
          >
            <div className="flex-1 flex flex-col justify-center items-center text-center">
              <div className="relative flex items-center justify-center mb-10">
                {isListening && <div className="absolute w-40 h-40 bg-purple-500 rounded-full mix-blend-screen filter blur-xl opacity-40 animate-ping"></div>}
                <div className="w-24 h-24 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-full flex items-center justify-center shadow-2xl z-10">
                  <Mic size={48} className="text-white" />
                </div>
              </div>
              <h2 className="text-3xl font-bold mb-4">What is your first name?</h2>
              <p className="text-gray-300 text-lg leading-relaxed mb-12 px-4">Iris uses your name to identify you in chats.</p>
              <div className="w-full bg-gray-800 border-2 border-purple-500/50 rounded-3xl p-6 flex flex-col items-center justify-center gap-4 shadow-2xl">
                <span className="font-bold text-xl uppercase tracking-widest text-purple-300 h-8">{statusText !== "Double tap to speak" ? statusText : ""}</span>
                <div className="w-full h-px bg-gray-700"></div>
                <p className="font-bold text-lg">Double tap to speak</p>
              </div>
            </div>
          </div>
        )}

        {/* STATE 4: SETUP CODE */}
        {appState === 'setup_code' && (
          <div 
            className="absolute inset-0 bg-gray-900 flex flex-col z-40 p-6 text-white cursor-pointer select-none animate-in fade-in slide-in-from-right-8 duration-500"
            onDoubleClick={finishSetup}
          >
            <div className="flex-1 flex flex-col justify-center items-center text-center">
              <div className="w-24 h-24 bg-gradient-to-br from-green-500 to-emerald-600 rounded-full flex items-center justify-center shadow-2xl mb-10">
                <CheckCircle2 size={48} className="text-white" />
              </div>
              <h2 className="text-3xl font-bold mb-2">Welcome, {userName}!</h2>
              <p className="text-gray-300 text-lg leading-relaxed mb-8 px-4">Your account is ready. Your unique Iris Code is:</p>
              <div className="bg-gray-800 px-8 py-4 rounded-3xl border-4 border-indigo-500 mb-12 shadow-[0_0_30px_rgba(99,102,241,0.3)]">
                <span className="text-6xl font-black tracking-[0.2em] text-white">{userCode}</span>
              </div>
              <div className="w-full bg-gray-800 border-2 border-purple-500/50 rounded-3xl p-6 flex flex-col gap-4 shadow-2xl">
                <p className="font-semibold text-purple-300 uppercase tracking-widest text-sm">Share this code with friends so they can message you.</p>
                <div className="w-full h-px bg-gray-700"></div>
                <p className="font-bold text-lg">Double tap to enter Iris</p>
              </div>
            </div>
          </div>
        )}

        {/* STATE 5: MAIN APP */}
        {appState === 'main' && (
          <>
            <div className="flex justify-between items-center p-6 pb-2 pt-8 z-10 bg-white/50 dark:bg-gray-900/50 backdrop-blur-md">
              <h1 className="text-2xl font-black uppercase tracking-widest text-gray-900 dark:text-white">Iris</h1>
              <div className="flex gap-4">
                <button onClick={() => setDarkMode(!darkMode)} className="p-3 rounded-full bg-white dark:bg-gray-800 shadow-sm text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition-all">
                  {darkMode ? <Sun size={20} /> : <Moon size={20} />}
                </button>
                <button className="p-3 rounded-full bg-white dark:bg-gray-800 shadow-sm text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition-all">
                  <Settings size={20} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto overflow-x-hidden scrollbar-hide relative z-0">
              
              {/* PROFILE VIEW */}
              {activeTab === 'profile' && (
                <div className="p-6 animate-in fade-in slide-in-from-left-4 duration-500">
                  <div className="flex items-center gap-4 mb-8 bg-white dark:bg-gray-800 p-6 rounded-3xl shadow-sm">
                    <div className="w-20 h-20 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-full flex items-center justify-center shadow-lg">
                      <User size={40} className="text-white" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-bold text-gray-900 dark:text-white">{userName}</h2>
                      <p className="text-purple-600 dark:text-purple-400 font-bold text-lg">Code: {userCode}</p>
                      <p className="text-gray-500 dark:text-gray-400 text-xs uppercase tracking-widest mt-1">Verified User</p>
                    </div>
                  </div>
                  <h3 className="text-sm font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 mb-4 px-2">Analysis History</h3>
                  <div className="space-y-4">
                    {galleryItems.slice(0, 3).map((item, i) => (
                      <div key={i} className="bg-white dark:bg-gray-800 p-5 rounded-2xl shadow-sm">
                        <p className="text-gray-700 dark:text-gray-300 font-medium">"{item.description}"</p>
                      </div>
                    ))}
                    {galleryItems.length === 0 && <p className="text-gray-500 px-2">No history yet.</p>}
                  </div>
                </div>
              )}

              {/* HOME / VOICE VIEW */}
              {activeTab === 'voice' && (
                <div onDoubleClick={handleVoiceTap} className="absolute inset-0 flex flex-col items-center justify-center p-6 cursor-pointer select-none">
                  <div className="relative flex items-center justify-center mb-12">
                    {isListening && (
                      <>
                        <div className="absolute w-48 h-48 bg-purple-500 rounded-full mix-blend-screen filter blur-2xl opacity-40 animate-ping" style={{ animationDuration: '2s' }}></div>
                        <div className="absolute w-64 h-64 bg-indigo-500 rounded-full mix-blend-screen filter blur-3xl opacity-20 animate-pulse"></div>
                      </>
                    )}
                    <div className={`relative w-44 h-44 rounded-full flex items-center justify-center shadow-2xl transition-all duration-700 ease-in-out border-8 border-white/10 ${isListening ? 'bg-gradient-to-tr from-purple-600 to-indigo-500 scale-105 shadow-purple-500/50' : 'bg-gradient-to-tr from-gray-100 to-white dark:from-gray-800 dark:to-gray-900'}`}>
                      {isListening ? <Radio className="text-white animate-pulse" size={64} /> : <Mic className="text-purple-500 dark:text-purple-400" size={64} />}
                    </div>
                  </div>
                  <h2 className="text-2xl font-bold text-gray-800 dark:text-white text-center mb-4 px-4 h-16 flex items-center justify-center">
                    {statusText}
                  </h2>
                </div>
              )}

              {/* CHAT VIEW */}
              {activeTab === 'chat' && (
                <div className="h-full flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-500">
                  {!activeChatUser ? (
                    <div className="p-6 flex-1 flex flex-col">
                      <h2 className="text-3xl font-black text-gray-900 dark:text-white mb-6 uppercase tracking-wider">Messages</h2>
                      <p className="text-gray-500 dark:text-gray-400 font-bold mb-4 px-2 uppercase tracking-widest text-xs">Contacts Online</p>
                      <div className="space-y-4 flex-1">
                        {usersList.length === 0 ? (
                           <p className="text-gray-500 text-center mt-10">No other users found. Share your Iris code!</p>
                        ) : usersList.map((usr, i) => {
                          const unreadCount = messages.filter(m => m.senderId === usr.uid && !m.isRead).length;
                          return (
                            <button 
                              key={i} 
                              onClick={() => setActiveChatUser(usr)}
                              className="w-full bg-white dark:bg-gray-800 p-5 rounded-3xl flex items-center gap-5 shadow-sm active:scale-95 transition-all text-left border-2 border-transparent focus:border-purple-500"
                            >
                              <div className={`w-14 h-14 rounded-full flex items-center justify-center text-xl font-bold text-white ${unreadCount > 0 ? 'bg-gradient-to-br from-purple-500 to-indigo-500 shadow-lg shadow-purple-500/40' : 'bg-gray-300 dark:bg-gray-700'}`}>
                                {usr.name ? usr.name[0].toUpperCase() : '?'}
                              </div>
                              <div className="flex-1">
                                <h3 className="text-xl font-bold text-gray-900 dark:text-white">{usr.name} <span className="text-sm text-gray-400">#{usr.irisCode}</span></h3>
                                <p className={`text-sm ${unreadCount > 0 ? 'text-purple-600 dark:text-purple-400 font-bold' : 'text-gray-500 dark:text-gray-400 font-medium'}`}>
                                  {unreadCount > 0 ? `${unreadCount} new voice message(s)` : 'Tap to open chat'}
                                </p>
                              </div>
                              {unreadCount > 0 && <div className="w-3 h-3 rounded-full bg-purple-500 animate-pulse"></div>}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="p-6 flex-1 flex flex-col h-full bg-gray-100 dark:bg-gray-900">
                      <div className="flex items-center gap-4 mb-6">
                        <button 
                          onClick={() => setActiveChatUser(null)}
                          className="p-3 bg-white dark:bg-gray-800 rounded-full text-gray-800 dark:text-white shadow-sm active:scale-90 transition-all"
                        >
                          <ArrowLeft size={24} />
                        </button>
                        <div>
                          <h2 className="text-2xl font-bold text-gray-800 dark:text-white">{activeChatUser.name}</h2>
                          <p className="text-purple-600 dark:text-purple-400 text-xs font-bold uppercase tracking-widest">Active Chat</p>
                        </div>
                      </div>

                      <button 
                        onClick={() => playLatestMessage(activeChatUser.uid)}
                        className="flex-1 bg-white dark:bg-gray-800 rounded-3xl shadow-md flex flex-col items-center justify-center gap-4 mb-4 active:bg-gray-50 dark:active:bg-gray-700 transition-colors border-4 border-transparent focus:border-purple-500"
                      >
                        <div className="w-20 h-20 bg-purple-100 dark:bg-purple-900/50 rounded-full flex items-center justify-center">
                          <Volume2 size={40} className="text-purple-600 dark:text-purple-400" />
                        </div>
                        <span className="text-2xl font-black text-gray-800 dark:text-white uppercase tracking-wider">Tap to Play</span>
                        <span className="text-gray-500 dark:text-gray-400 font-bold text-sm">Plays latest message</span>
                      </button>

                      <button 
                        onPointerDown={startRecording}
                        onPointerUp={handleSendVoiceMessage}
                        onPointerLeave={isRecording ? handleSendVoiceMessage : undefined}
                        className={`flex-1 rounded-3xl shadow-xl flex flex-col items-center justify-center gap-4 text-white active:scale-[0.98] transition-all ${isRecording ? 'bg-red-500 animate-pulse' : 'bg-gradient-to-br from-purple-600 to-indigo-600'}`}
                      >
                        <div className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center backdrop-blur-sm">
                          <Mic size={40} className="text-white" />
                        </div>
                        <span className="text-2xl font-black uppercase tracking-wider">{isRecording ? "Recording..." : "Hold to Record"}</span>
                        <span className="text-purple-200 font-bold text-sm">{isRecording ? "Release to send" : "Release to send"}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* CAMERA / SCAN VIEW */}
              {activeTab === 'camera' && (
                <div className="h-full flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-500">
                  {scanState === 'idle' && (
                    <div className="p-6 h-full flex flex-col">
                      <h2 className="text-3xl font-black text-gray-900 dark:text-white mb-6 uppercase tracking-wider">Environment</h2>
                      <div className="flex-1 flex flex-col gap-6">
                        <button 
                          onClick={handleScan}
                          className="flex-1 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-3xl shadow-xl flex flex-col items-center justify-center gap-4 text-white active:scale-95 transition-transform"
                        >
                          <Camera size={64} />
                          <span className="text-3xl font-black tracking-wide">Snap & Describe</span>
                          <span className="text-indigo-100 font-bold uppercase tracking-widest text-sm">Tap to scan</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {(scanState === 'capturing' || scanState === 'analyzing') && (
                    <div className="absolute inset-0 bg-gray-900 z-50 flex flex-col items-center justify-center p-6 animate-in fade-in duration-300">
                      <div className="relative w-48 h-48 flex items-center justify-center mb-8">
                        <div className="absolute inset-0 border-4 border-indigo-500 rounded-full animate-ping opacity-20" style={{ animationDuration: '1.5s' }}></div>
                        <div className="absolute inset-4 border-4 border-purple-500 rounded-full animate-ping opacity-40 delay-150" style={{ animationDuration: '1.5s' }}></div>
                        <div className="w-24 h-24 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-full flex items-center justify-center shadow-xl shadow-purple-500/50 animate-pulse">
                           {scanState === 'capturing' ? <Camera size={40} className="text-white" /> : <Radio size={40} className="text-white" />}
                        </div>
                      </div>
                      <h2 className="text-3xl font-black text-white mb-2 text-center tracking-wider">
                        {scanState === 'capturing' ? 'CAPTURING...' : 'ANALYZING...'}
                      </h2>
                    </div>
                  )}

                  {scanState === 'result' && (
                    <div className="absolute inset-0 bg-white dark:bg-gray-900 z-50 flex flex-col p-6 animate-in slide-in-from-bottom-full duration-500">
                      <div className="flex justify-between items-center mb-8 pt-4">
                        <button 
                          onClick={() => setScanState('idle')}
                          className="p-3 bg-gray-100 dark:bg-gray-800 rounded-full text-gray-800 dark:text-white shadow-sm active:scale-90 transition-all"
                        >
                          <ArrowLeft size={24} />
                        </button>
                        <span className="text-purple-600 dark:text-purple-400 font-bold tracking-widest uppercase text-sm">Saved to Gallery</span>
                      </div>
                      <div className="flex-1 flex flex-col items-center justify-center">
                        <div className="w-24 h-24 bg-purple-100 dark:bg-purple-900/50 rounded-full flex items-center justify-center mb-8"
                             onClick={() => playAudio(scanResult)}>
                          <Volume2 size={48} className="text-purple-600 dark:text-purple-400 animate-pulse" />
                        </div>
                        <h3 className="text-2xl font-bold text-gray-800 dark:text-white text-center mb-6 leading-relaxed px-4">
                          "{scanResult}"
                        </h3>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* GALLERY VIEW */}
              {activeTab === 'gallery' && (
                <div className="p-6 h-full flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-500">
                  <h2 className="text-3xl font-black text-gray-900 dark:text-white mb-6 uppercase tracking-wider">Gallery</h2>
                  <p className="text-gray-500 dark:text-gray-400 font-bold mb-3 px-2 uppercase tracking-widest text-xs">Recent (Tap arrows to navigate)</p>

                  {galleryItems.length === 0 ? (
                    <div className="flex-1 w-full bg-white dark:bg-gray-800 p-6 rounded-3xl shadow-xl flex items-center justify-center text-gray-500">
                       No images in gallery yet. Go scan something!
                    </div>
                  ) : (
                    <div className="flex-1 w-full bg-white dark:bg-gray-800 p-6 rounded-3xl shadow-xl border-4 border-transparent flex flex-col relative overflow-hidden group cursor-pointer"
                         onClick={() => playAudio(galleryItems[galleryIndex].description)}>
                      <div className="absolute top-4 right-4 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 px-4 py-1 rounded-full text-xs font-black shadow-sm z-10">
                        {galleryIndex + 1} / {galleryItems.length}
                      </div>
                      <div className="w-full h-40 bg-gray-100 dark:bg-gray-900 rounded-2xl overflow-hidden mb-4 relative">
                        <img src={galleryItems[galleryIndex].imageUrl} alt="Scan" className="w-full h-full object-cover opacity-80" />
                      </div>
                      <div className="flex-1 flex flex-col justify-center">
                        <p className="text-gray-600 dark:text-gray-300 text-lg font-medium leading-snug">
                          "{galleryItems[galleryIndex].description}"
                        </p>
                      </div>
                      <div className="w-full mt-4 pt-4 border-t-2 border-gray-100 dark:border-gray-700 flex justify-between items-center text-gray-400 dark:text-gray-500 font-black uppercase tracking-widest text-xs">
                        <span onClick={(e) => { e.stopPropagation(); if (galleryIndex < galleryItems.length - 1) setGalleryIndex(prev => prev + 1); }} className="p-2 active:text-purple-500">← Older</span>
                        <span className="text-purple-600 dark:text-purple-400">Tap to Hear</span>
                        <span onClick={(e) => { e.stopPropagation(); if (galleryIndex > 0) setGalleryIndex(prev => prev - 1); }} className="p-2 active:text-purple-500">Newer →</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Navigation */}
            <div className="bg-white dark:bg-gray-900 border-t-2 border-gray-100 dark:border-gray-800 p-4 pb-8 z-10 flex justify-between items-center px-4">
              <NavButton icon={<User size={24} />} label="Profile" isActive={activeTab === 'profile'} onClick={() => { setActiveTab('profile'); setScanState('idle'); }} />
              <NavButton icon={<MessageCircle size={24} />} label="Chat" isActive={activeTab === 'chat'} onClick={() => { setActiveTab('chat'); setScanState('idle'); }} />
              
              <button 
                onClick={() => { setActiveTab('voice'); setScanState('idle'); }}
                className={`flex flex-col items-center justify-center -mt-8 relative z-20 transition-transform ${activeTab === 'voice' ? 'scale-110' : 'active:scale-95'}`}
              >
                <div className={`w-16 h-16 rounded-full flex items-center justify-center shadow-xl border-4 border-gray-100 dark:border-gray-900 transition-colors ${activeTab === 'voice' ? 'bg-gradient-to-tr from-purple-600 to-indigo-600' : 'bg-gray-800 dark:bg-gray-700'}`}>
                  <Mic size={32} className="text-white" />
                </div>
                <span className={`text-[10px] font-black uppercase tracking-widest mt-2 ${activeTab === 'voice' ? 'text-purple-600 dark:text-purple-400' : 'text-gray-500 dark:text-gray-500'}`}>
                  Home
                </span>
              </button>

              <NavButton icon={<Camera size={24} />} label="Scan" isActive={activeTab === 'camera'} onClick={() => { setActiveTab('camera'); }} />
              <NavButton icon={<ImageIcon size={24} />} label="Gallery" isActive={activeTab === 'gallery'} onClick={() => { setActiveTab('gallery'); setScanState('idle'); }} />
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const NavButton = ({ icon, label, isActive, onClick }) => (
  <button 
    onClick={onClick}
    className={`flex flex-col items-center gap-1 p-2 transition-all ${isActive ? 'text-purple-600 dark:text-purple-400 scale-110' : 'text-gray-400 dark:text-gray-600 hover:text-purple-400 active:scale-90'}`}
  >
    <div className={`p-2 rounded-2xl transition-colors ${isActive ? 'bg-purple-100 dark:bg-purple-900/40' : 'bg-transparent'}`}>
      {icon}
    </div>
    <span className="text-[10px] font-black uppercase tracking-widest">{label}</span>
  </button>
);

export default App;