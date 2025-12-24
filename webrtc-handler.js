class WebRTCHandler {
    constructor() {
        this.peerConnection = null;
        this.dataChannel = null;
        this.localStream = null;
        this.audioElement = null;
        this.audioContext = null;
        this.analyser = null;
        this.audioSource = null;
        this.audioProcessor = null;
        this.audioBuffer = [];
        this.isRecording = false;
        this.isConnected = false;
        this.onTranscriptionCallback = null;
        this.onConnectionStateCallback = null;
        // Event handler references for cleanup
        this.handleTrack = null;
        this.handleConnectionStateChange = null;
        this.handleDataChannel = null;
    }

    async initialize() {
        try {
            this.setupAudioElement();
            await this.setupPeerConnection();
            await this.setupMediaStream();
            this.setupDataChannel();
            return true;
        } catch (error) {
            console.error('WebRTC initialization failed:', error);
            throw error;
        }
    }

    setupAudioElement() {
        this.audioElement = document.createElement('audio');
        this.audioElement.autoplay = true;
        this.audioElement.style.display = 'none';
        document.body.appendChild(this.audioElement);
    }

    async setupPeerConnection() {
        const configuration = {
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' }
            ]
        };

        this.peerConnection = new RTCPeerConnection(configuration);

        // Store event handlers for later removal
        this.handleTrack = (event) => {
            console.log('Received remote track');
            this.audioElement.srcObject = event.streams[0];
        };

        this.handleConnectionStateChange = () => {
            if (!this.peerConnection) {
                console.log('Ignoring connection state change - connection is null');
                return;
            }
            
            const state = this.peerConnection.connectionState;
            console.log('Connection state changed:', state);
            this.isConnected = state === 'connected';
            
            if (this.onConnectionStateCallback) {
                this.onConnectionStateCallback(state);
            }
        };

        this.handleDataChannel = (event) => {
            const channel = event.channel;
            channel.onmessage = (e) => {
                try {
                    const data = JSON.parse(e.data);
                    this.handleRealtimeEvent(data);
                } catch (error) {
                    console.error('Failed to parse data channel message:', error);
                }
            };
        };

        // Add event listeners
        this.peerConnection.addEventListener('track', this.handleTrack);
        this.peerConnection.addEventListener('connectionstatechange', this.handleConnectionStateChange);
        this.peerConnection.addEventListener('datachannel', this.handleDataChannel);
    }

    async setupMediaStream() {
        try {
            const constraints = {
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                    sampleRate: 24000
                }
            };

            this.localStream = await navigator.mediaDevices.getUserMedia(constraints);
            
            // const audioTrack = this.localStream.getAudioTracks()[0];
            // if (audioTrack) {
            //     this.peerConnection.addTrack(audioTrack, this.localStream);
            // }
            this.peerConnection.addTrack(this.localStream.getTracks()[0]);

            // Setup audio level monitoring immediately after getting stream
            this.setupAudioLevelMonitoring();

            return this.localStream;
        } catch (error) {
            console.error('Failed to get user media:', error);
            throw error;
        }
    }

    setupAudioLevelMonitoring() {
        try {
            this.audioContext = new AudioContext({ sampleRate: 24000 });
            this.audioSource = this.audioContext.createMediaStreamSource(this.localStream);
            this.analyser = this.audioContext.createAnalyser();
            this.analyser.fftSize = 256;
            this.analyser.smoothingTimeConstant = 0.8;
            this.audioSource.connect(this.analyser);
            
            console.log('Audio level monitoring setup complete');
        } catch (error) {
            console.error('Failed to setup audio level monitoring:', error);
        }
    }

    setupDataChannel() {
        this.dataChannel = this.peerConnection.createDataChannel('oai-events');
        
        this.dataChannel.onopen = () => {
            console.log('Data channel opened');
        };

        this.dataChannel.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                this.handleRealtimeEvent(data);
            } catch (error) {
                console.error('Failed to parse data channel message:', error);
            }
        };

        this.dataChannel.onerror = (error) => {
            console.error('Data channel error:', error);
        };
    }

    async connectToOpenAI() {
        console.log('connectToOpenAI()');
        try {
            const apiKey = configManager.validateApiKey();
            
            // Step 1: Create transcription session and get client_secret
            const sessionResponse = await this.createTranscriptionSession(apiKey);
            const clientSecret = sessionResponse.client_secret.value;
            
            // Step 2: Ensure we have a fresh PeerConnection
            console.log(`PeerConnection state before offer: ${this.peerConnection.signalingState}`);
            
            // Step 3: Create WebRTC offer
            const offer = await this.peerConnection.createOffer();
            await this.peerConnection.setLocalDescription(offer);
            
            console.log(`PeerConnection state after setLocalDescription: ${this.peerConnection.signalingState}`);
            
            // Wait for ICE gathering to complete
            await this.waitForIceGatheringComplete();

            // Step 4: Connect with client_secret
            const baseUrl = 'https://api.openai.com/v1/realtime';
            
            const response = await fetch(baseUrl, {
                method: 'POST',
                body: offer.sdp,
                headers: {
                    'Authorization': `Bearer ${clientSecret}`,
                    'Content-Type': 'application/sdp'
                }
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`HTTP error! status: ${response.status} - ${errorText}`);
            }

            const answerSdp = await response.text();
            const answer = {
                type: 'answer',
                sdp: answerSdp
            };

            // Step 5: Check state before setting remote description
            console.log(`PeerConnection state before setRemoteDescription: ${this.peerConnection.signalingState}`);
            
            if (this.peerConnection.signalingState === 'have-local-offer') {
                await this.peerConnection.setRemoteDescription(answer);
                console.log(`PeerConnection state after setRemoteDescription: ${this.peerConnection.signalingState}`);
            } else {
                // If not in the right state, try to recover
                console.warn(`Unexpected signaling state: ${this.peerConnection.signalingState}. Attempting recovery...`);
                
                if (this.peerConnection.signalingState === 'stable') {
                    // Re-create offer if we're in stable state
                    const newOffer = await this.peerConnection.createOffer();
                    await this.peerConnection.setLocalDescription(newOffer);
                    
                    // Re-send the new offer
                    const retryResponse = await fetch(baseUrl, {
                        method: 'POST',
                        body: newOffer.sdp,
                        headers: {
                            'Authorization': `Bearer ${clientSecret}`,
                            'Content-Type': 'application/sdp'
                        }
                    });
                    
                    if (retryResponse.ok) {
                        const retryAnswerSdp = await retryResponse.text();
                        const retryAnswer = { type: 'answer', sdp: retryAnswerSdp };
                        await this.peerConnection.setRemoteDescription(retryAnswer);
                    } else {
                        throw new Error(`Retry failed: ${retryResponse.status}`);
                    }
                } else {
                    throw new Error(`Cannot set remote description in state: ${this.peerConnection.signalingState}`);
                }
            }
            
            return true;
        } catch (error) {
            console.error('Failed to connect to OpenAI:', error);
            throw error;
        }
    }

    async resetPeerConnection() {
        console.log('Resetting PeerConnection...');
        
        // Close existing connection
        if (this.peerConnection) {
            this.peerConnection.close();
        }
        
        // Recreate PeerConnection
        await this.setupPeerConnection();
        this.setupDataChannel();
        
        // Re-add tracks
        if (this.localStream) {
            this.localStream.getTracks().forEach(track => {
                this.peerConnection.addTrack(track, this.localStream);
            });
        }
    }

    waitForIceGatheringComplete() {
        return new Promise((resolve) => {
            if (this.peerConnection.iceGatheringState === 'complete') {
                resolve();
                return;
            }
            
            const checkState = () => {
                if (this.peerConnection.iceGatheringState === 'complete') {
                    this.peerConnection.removeEventListener('icegatheringstatechange', checkState);
                    resolve();
                }
            };
            
            this.peerConnection.addEventListener('icegatheringstatechange', checkState);
            
            // Timeout after 5 seconds
            setTimeout(() => {
                this.peerConnection.removeEventListener('icegatheringstatechange', checkState);
                resolve();
            }, 5000);
        });
    }

    async createTranscriptionSession(apiKey) {
        // Ref. https://platform.openai.com/docs/guides/realtime-transcription
        const sessionConfig = {
            input_audio_format: 'pcm16',
            input_audio_transcription: {
                model: 'gpt-4o-transcribe',
                prompt: '',
                language: 'ja'
            },
            turn_detection: {
                type: 'server_vad',
                threshold: 0.5,
                prefix_padding_ms: 300,
                silence_duration_ms: 500
            },
            input_audio_noise_reduction: {
                type: 'near_field'
            },
            include: [
                'item.input_audio_transcription.logprobs'
            ]
        };

        const response = await fetch('https://api.openai.com/v1/realtime/transcription_sessions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(sessionConfig)
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Failed to create transcription session: ${response.status} - ${errorText}`);
        }

        return await response.json();
    }


    handleRealtimeEvent(event) {
        console.log('Received realtime event:', event);

        switch (event.type) {
            case 'conversation.item.input_audio_transcription.completed':
                if (this.onTranscriptionCallback && event.transcript) {
                    this.onTranscriptionCallback(event.transcript, 'final', event.item_id);
                }
                break;

            case 'conversation.item.input_audio_transcription.delta':
                if (this.onTranscriptionCallback && event.delta) {
                    this.onTranscriptionCallback(event.delta, 'partial', event.item_id);
                }
                break;

            case 'input_audio_buffer.committed':
                console.log('Audio buffer committed:', event.item_id);
                break;

            case 'transcription_session.created':
                console.log('Transcription session created successfully');
                break;

            case 'error':
                console.error('Realtime API error:', event.error);
                if (this.onTranscriptionCallback) {
                    this.onTranscriptionCallback(`エラー: ${event.error.message}`, 'error');
                }
                break;

            default:
                console.log('Unhandled event type:', event.type);
        }
    }

    startAudioInput() {
        if (!this.localStream) {
            console.error('No local stream available');
            return;
        }

        this.isRecording = true;
        this.audioBuffer = [];
        this.setupAudioCapture();
    }

    stopAudioInput() {
        this.isRecording = false;
        
        // Send any remaining audio data
        if (this.audioBuffer.length > 0) {
            this.sendAudioBuffer();
        }
        
        if (this.audioContext) {
            this.audioContext.close();
            this.audioContext = null;
        }
        
        // Commit the audio buffer
        setTimeout(() => {
            if (this.dataChannel && this.dataChannel.readyState === 'open') {
                const commitEvent = {
                    type: 'input_audio_buffer.commit'
                };
                this.dataChannel.send(JSON.stringify(commitEvent));
            }
        }, 100); // Give some time for final audio data to be sent
    }

    setupAudioCapture() {
        try {
            // Use existing audioSource and create processor for recording
            this.audioProcessor = this.audioContext.createScriptProcessor(4096, 1, 1);

            this.audioProcessor.onaudioprocess = (event) => {
                if (!this.isRecording || !this.dataChannel || this.dataChannel.readyState !== 'open') {
                    return;
                }

                const inputBuffer = event.inputBuffer;
                const audioData = inputBuffer.getChannelData(0);
                
                // Convert float32 to int16 PCM and add to buffer
                const pcmData = new Int16Array(audioData.length);
                for (let i = 0; i < audioData.length; i++) {
                    pcmData[i] = Math.max(-32768, Math.min(32767, audioData[i] * 32768));
                }
                
                this.audioBuffer.push(pcmData);
                
                // Check if we have enough audio data (100ms = 2400 samples at 24kHz)
                const totalSamples = this.audioBuffer.reduce((sum, chunk) => sum + chunk.length, 0);
                const durationMs = (totalSamples / 24000) * 1000;
                
                if (durationMs >= 100) {
                    this.sendAudioBuffer();
                }
            };

            // Connect the existing source to the processor
            this.audioSource.connect(this.audioProcessor);
            this.audioProcessor.connect(this.audioContext.destination);
            
        } catch (error) {
            console.error('Failed to setup audio capture:', error);
        }
    }

    sendAudioBuffer() {
        if (this.audioBuffer.length === 0) return;

        // Combine all audio chunks
        const totalSamples = this.audioBuffer.reduce((sum, chunk) => sum + chunk.length, 0);
        const combinedBuffer = new Int16Array(totalSamples);
        
        let offset = 0;
        for (const chunk of this.audioBuffer) {
            combinedBuffer.set(chunk, offset);
            offset += chunk.length;
        }
        
        // Convert to base64
        const bytes = new Uint8Array(combinedBuffer.buffer);
        const base64Audio = btoa(String.fromCharCode.apply(null, bytes));
        
        const inputEvent = {
            type: 'input_audio_buffer.append',
            audio: base64Audio
        };
        
        if (this.dataChannel && this.dataChannel.readyState === 'open') {
            this.dataChannel.send(JSON.stringify(inputEvent));
        }
        
        // Clear the buffer
        this.audioBuffer = [];
    }

    disconnect() {
        console.log('Initiating disconnect...');
        
        this.isRecording = false;
        this.isConnected = false;

        if (this.audioProcessor) {
            this.audioProcessor.disconnect();
            this.audioProcessor = null;
        }

        if (this.audioSource) {
            this.audioSource.disconnect();
            this.audioSource = null;
        }

        if (this.audioContext) {
            this.audioContext.close();
            this.audioContext = null;
        }

        if (this.analyser) {
            this.analyser = null;
        }

        if (this.localStream) {
            this.localStream.getTracks().forEach(track => track.stop());
            this.localStream = null;
        }

        if (this.dataChannel) {
            this.dataChannel.close();
            this.dataChannel = null;
        }

        if (this.peerConnection) {
            // Remove event listeners IMMEDIATELY to prevent any callbacks
            if (this.handleTrack) {
                this.peerConnection.removeEventListener('track', this.handleTrack);
                this.handleTrack = null;
            }
            if (this.handleConnectionStateChange) {
                this.peerConnection.removeEventListener('connectionstatechange', this.handleConnectionStateChange);
                this.handleConnectionStateChange = null;
            }
            if (this.handleDataChannel) {
                this.peerConnection.removeEventListener('datachannel', this.handleDataChannel);
                this.handleDataChannel = null;
            }
            
            // Also remove any existing onXXX handlers as a safety measure
            this.peerConnection.ontrack = null;
            this.peerConnection.onconnectionstatechange = null;
            this.peerConnection.ondatachannel = null;
            this.peerConnection.oniceconnectionstatechange = null;
            this.peerConnection.onicegatheringstatechange = null;
            
            this.peerConnection.close();
            this.peerConnection = null;
        }

        if (this.audioElement) {
            this.audioElement.remove();
            this.audioElement = null;
        }
        
        console.log('Disconnect completed');
    }

    setTranscriptionCallback(callback) {
        this.onTranscriptionCallback = callback;
    }

    setConnectionStateCallback(callback) {
        this.onConnectionStateCallback = callback;
    }

    getAudioLevel() {
        if (!this.audioContext || !this.analyser) {
            console.log('Audio context or analyser not available');
            return 0;
        }

        try {
            const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
            this.analyser.getByteTimeDomainData(dataArray);

            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) {
                const sample = (dataArray[i] - 128) / 128;
                sum += sample * sample;
            }
            
            const rms = Math.sqrt(sum / dataArray.length);
            const level = Math.min(rms * 10, 1); // Amplify and cap at 1
            
            return level;
        } catch (error) {
            console.error('Error getting audio level:', error);
            return 0;
        }
    }
}