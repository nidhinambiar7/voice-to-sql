// frontend/src/App.js
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import './App.css';

function App() {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [sqlQuery, setSqlQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [recognition, setRecognition] = useState(null);

  // Initialize speech recognition
  useEffect(() => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognitionInstance = new SpeechRecognition();
      
      recognitionInstance.continuous = false;
      recognitionInstance.interimResults = false;
      recognitionInstance.lang = 'en-US';
      recognitionInstance.maxAlternatives = 1;

      recognitionInstance.onstart = () => {
        console.log('Voice recognition started');
        setError('');
      };

      recognitionInstance.onresult = (event) => {
        const voiceText = event.results[0][0].transcript;
        console.log('Voice recognized:', voiceText);
        setTranscript(voiceText);
        setIsListening(false);
        handleVoiceQuery(voiceText);
      };

      recognitionInstance.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        let errorMessage = 'Voice recognition failed. ';
        
        switch(event.error) {
          case 'no-speech':
            errorMessage += 'No speech was detected. Please try again.';
            break;
          case 'audio-capture':
            errorMessage += 'No microphone was found. Please check your microphone.';
            break;
          case 'not-allowed':
            errorMessage += 'Microphone access was denied. Please allow microphone access.';
            break;
          case 'network':
            errorMessage += 'Network error occurred. Please check your connection.';
            break;
          default:
            errorMessage += 'Please try again.';
        }
        
        setError(errorMessage);
        setIsListening(false);
      };

      recognitionInstance.onend = () => {
        console.log('Voice recognition ended');
        setIsListening(false);
      };

      setRecognition(recognitionInstance);
    } else {
      setError('Speech recognition not supported in this browser. Please use Chrome or Edge.');
    }
  }, []);

  // Handle voice query
  const handleVoiceQuery = async (voiceText) => {
    setLoading(true);
    setError('');
    
    try {
      const response = await axios.post('http://localhost:5000/api/query', {
        naturalLanguage: voiceText
      });

      if (response.data.success) {
        setSqlQuery(response.data.generatedSQL);
        setResults(response.data.results || []);
      } else {
        setError(response.data.error || 'Query failed');
      }
    } catch (err) {
      console.error('API Error:', err);
      setError('Failed to connect to server. Make sure backend is running.');
    } finally {
      setLoading(false);
    }
  };

  // Start listening
  const startListening = () => {
    if (recognition) {
      console.log('Starting voice recognition...');
      setIsListening(true);
      setError('');
      setTranscript('');
      
      try {
        recognition.start();
      } catch (error) {
        console.error('Error starting recognition:', error);
        setError('Failed to start voice recognition. Please try again.');
        setIsListening(false);
      }
    } else {
      setError('Voice recognition not available. Please use text input.');
    }
  };

  // Stop listening
  const stopListening = () => {
    if (recognition) {
      recognition.stop();
      setIsListening(false);
    }
  };

  // Handle text input (for testing)
  const handleTextQuery = () => {
    if (transcript.trim()) {
      handleVoiceQuery(transcript);
    }
  };

  return (
    <div className="App">
      <header className="App-header">
        <h1>Voice-to-SQL Query Tool</h1>
        
        {/* Voice Input Section */}
        <div className="voice-section">
          <button 
            onClick={isListening ? stopListening : startListening}
            disabled={loading}
            className={`voice-button ${isListening ? 'listening' : ''}`}
          >
            {isListening ? '🎤 Listening... Click to stop' : '🎤 Start Voice Query'}
          </button>
          
          {/* Voice Tips */}
          <div className="voice-tips">
            <p><strong>Voice Tips:</strong> Speak clearly and try: "show me all customers" or "find products under 50 dollars"</p>
          </div>
          
          {/* Text Input for Testing */}
          <div className="text-input-section">
            <input
              type="text"
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Or type your query here..."
              className="text-input"
            />
            <button onClick={handleTextQuery} disabled={loading}>
              Send Query
            </button>
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="loading">
            <p>Processing your query...</p>
          </div>
        )}

        {/* Error Display */}
        {error && (
          <div className="error">
            <p>❌ {error}</p>
          </div>
        )}

        {/* Transcript Display */}
        {transcript && (
          <div className="transcript">
            <h3>Your Query:</h3>
            <p>"{transcript}"</p>
          </div>
        )}

        {/* Generated SQL Display */}
        {sqlQuery && (
          <div className="sql-query">
            <h3>Generated SQL:</h3>
            <pre>{sqlQuery}</pre>
          </div>
        )}

        {/* Results Display */}
        {results.length > 0 && (
          <div className="results">
            <h3>Results ({results.length} rows):</h3>
            <div className="table-container">
              <table className="results-table">
                <thead>
                  <tr>
                    {Object.keys(results[0]).map(key => (
                      <th key={key}>{key}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {results.map((row, index) => (
                    <tr key={index}>
                      {Object.values(row).map((value, i) => (
                        <td key={i}>
                          {value instanceof Date ? value.toLocaleString() : 
                           value === null ? 'NULL' : String(value)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </header>
    </div>
  );
}

export default App;