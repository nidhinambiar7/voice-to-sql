// frontend/src/components/VoiceInput.js
import React, { useState, useEffect } from 'react';
import './VoiceInput.css';

const VoiceInput = ({ onTranscript, onError }) => {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [recognition, setRecognition] = useState(null);
  const [browserSupported, setBrowserSupported] = useState(true);

  useEffect(() => {
    // Check if browser supports Speech Recognition
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    
    if (!SpeechRecognition) {
      setBrowserSupported(false);
      onError('Speech recognition is not supported in this browser. Please use Chrome, Safari, or Edge.');
      return;
    }

    // Initialize Speech Recognition
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onstart = () => {
      console.log('🎤 Voice recognition started');
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      console.log('📝 Transcript:', transcript);
      setTranscript(transcript);
      onTranscript(transcript);
      setIsListening(false);
    };

    recognition.onend = () => {
      console.log('🛑 Voice recognition ended');
      setIsListening(false);
    };

    recognition.onerror = (event) => {
      console.error('❌ Speech recognition error:', event.error);
      setIsListening(false);
      
      let errorMessage = 'Voice recognition error: ';
      switch (event.error) {
        case 'no-speech':
          errorMessage += 'No speech detected. Please try again.';
          break;
        case 'audio-capture':
          errorMessage += 'No microphone found. Please check your microphone.';
          break;
        case 'not-allowed':
          errorMessage += 'Microphone access denied. Please allow microphone access.';
          break;
        case 'network':
          errorMessage += 'Network error. Please check your internet connection.';
          break;
        default:
          errorMessage += event.error;
      }
      onError(errorMessage);
    };

    setRecognition(recognition);
  }, [onTranscript, onError]);

  const startListening = () => {
    if (recognition && !isListening) {
      setTranscript('');
      recognition.start();
    }
  };

  const stopListening = () => {
    if (recognition && isListening) {
      recognition.stop();
    }
  };

  if (!browserSupported) {
    return (
      <div className="voice-input-container">
        <div className="error-message">
          ❌ Speech recognition is not supported in this browser. 
          Please use Chrome, Safari, or Edge.
        </div>
      </div>
    );
  }

  return (
    <div className="voice-input-container">
      <div className="microphone-section">
        <button
          className={`microphone-button ${isListening ? 'listening' : ''}`}
          onClick={isListening ? stopListening : startListening}
          disabled={!recognition}
        >
          {isListening ? (
            <div className="mic-icon listening-icon">🎤</div>
          ) : (
            <div className="mic-icon">🎙️</div>
          )}
        </button>
        
        <div className="status-text">
          {isListening ? 'Listening... Speak now!' : 'Click to start voice input'}
        </div>
      </div>

      {isListening && (
        <div className="listening-animation">
          <div className="sound-wave"></div>
          <div className="sound-wave"></div>
          <div className="sound-wave"></div>
        </div>
      )}

      {transcript && (
        <div className="transcript-display">
          <h3>You said:</h3>
          <p>"{transcript}"</p>
        </div>
      )}
    </div>
  );
};

export default VoiceInput;