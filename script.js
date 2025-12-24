class RealtimeTranscriptionApp {
    constructor() {
        this.webrtcHandler = new WebRTCHandler();
        this.isConnected = false;
        this.isRecording = false;
        this.isManuallyDisconnected = false;
        this.audioLevelInterval = null;
        this.transcriptionHistory = [];
        
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.updateUI();
        this.setupWebRTCCallbacks();
    }

    setupEventListeners() {
        document.getElementById('connect-btn').addEventListener('click', () => this.toggleConnection());
        document.getElementById('record-btn').addEventListener('click', () => this.toggleRecording());
        
        window.addEventListener('beforeunload', () => {
            this.cleanup();
        });
    }

    setupWebRTCCallbacks() {
        this.webrtcHandler.setTranscriptionCallback((text, type, itemId) => {
            this.handleTranscription(text, type, itemId);
        });

        this.webrtcHandler.setConnectionStateCallback((state) => {
            this.handleConnectionStateChange(state);
        });
    }

    async toggleConnection() {
        if (this.isConnected) {
            await this.disconnect();
        } else {
            await this.connect();
        }
    }

    async connect() {
        console.log('connect()');
        try {
            if (!configManager.hasApiKey()) {
                this.showError('APIキーが設定されていません。まずAPIキーを設定してください。');
                return;
            }

            // Reset manual disconnect flag when starting new connection
            this.isManuallyDisconnected = false;

            this.setConnectionStatus('接続中...', 'info');
            this.setConnectButton('接続中...', true);

            await this.webrtcHandler.initialize();
            await this.webrtcHandler.connectToOpenAI();

            this.isConnected = true;
            this.setConnectionStatus('接続済み', 'success');
            this.setConnectButton('切断', false);
            this.enableRecording(true);

        } catch (error) {
            console.error('Connection failed:', error);
            this.setConnectionStatus(`接続エラー: ${error.message}`, 'error');
            this.setConnectButton('接続', false);
            this.enableRecording(false);
            this.isConnected = false;
        }
    }

    async disconnect() {
        try {
            console.log('Manual disconnect initiated');
            this.isManuallyDisconnected = true;
            
            this.stopRecording();
            this.webrtcHandler.disconnect();
            
            this.isConnected = false;
            this.setConnectionStatus('切断しました', 'info');
            this.setConnectButton('接続', false);
            this.enableRecording(false);
            this.addTranscriptionMessage('接続を切断しました。', 'info');
            
        } catch (error) {
            console.error('Disconnect failed:', error);
            this.showError(`切断エラー: ${error.message}`);
        }
    }

    toggleRecording() {
        if (this.isRecording) {
            this.stopRecording();
        } else {
            this.startRecording();
        }
    }

    startRecording() {
        if (!this.isConnected) {
            this.showError('録音を開始するには、まず接続してください。');
            return;
        }

        try {
            this.webrtcHandler.startAudioInput();
            this.isRecording = true;
            
            this.setRecordButton('録音停止', 'recording');
            this.startAudioLevelMonitoring();
            this.addTranscriptionMessage('録音を開始しました...', 'info');
            
        } catch (error) {
            console.error('Recording start failed:', error);
            this.showError(`録音開始エラー: ${error.message}`);
        }
    }

    stopRecording() {
        if (!this.isRecording) return;

        try {
            this.webrtcHandler.stopAudioInput();
            this.isRecording = false;
            
            this.setRecordButton('録音開始', '');
            this.stopAudioLevelMonitoring();
            this.addTranscriptionMessage('録音を停止しました。', 'info');
            
        } catch (error) {
            console.error('Recording stop failed:', error);
            this.showError(`録音停止エラー: ${error.message}`);
        }
    }

    handleTranscription(text, type, itemId) {
        if (!text || text.trim() === '') return;

        const timestamp = new Date().toLocaleTimeString();
        const transcription = {
            text: text.trim(),
            type: type,
            timestamp: timestamp,
            itemId: itemId
        };

        if (type === 'partial') {
            this.updatePartialTranscription(transcription);
        } else {
            this.transcriptionHistory.push(transcription);
            this.displayTranscription(transcription);
        }
    }

    updatePartialTranscription(transcription) {
        const display = document.getElementById('transcription-display');
        let partialElement = display.querySelector('.transcription-text.partial[data-item-id="' + transcription.itemId + '"]');
        
        if (!partialElement) {
            partialElement = document.createElement('div');
            partialElement.className = 'transcription-text partial';
            partialElement.setAttribute('data-item-id', transcription.itemId);
            
            const timestampElement = document.createElement('div');
            timestampElement.className = 'timestamp';
            timestampElement.textContent = transcription.timestamp;
            
            const textElement = document.createElement('div');
            textElement.className = 'partial-text';
            
            partialElement.appendChild(timestampElement);
            partialElement.appendChild(textElement);
            display.appendChild(partialElement);
        }
        
        const textElement = partialElement.querySelector('.partial-text');
        textElement.textContent = transcription.text;
        display.scrollTop = display.scrollHeight;
    }

    handleConnectionStateChange(state) {
        console.log('Connection state changed to:', state);
        
        // Ignore all state changes if manually disconnected
        if (this.isManuallyDisconnected) {
            console.log('Ignoring connection state change - manually disconnected');
            return;
        }
        
        switch (state) {
            case 'connected':
                this.isConnected = true;
                this.setConnectionStatus('接続完了', 'success');
                this.setConnectButton('切断', false);
                this.enableRecording(true);
                break;
                
            case 'disconnected':
            case 'failed':
                this.isConnected = false;
                this.setConnectionStatus('接続が切断されました', 'error');
                this.setConnectButton('接続', false);
                this.enableRecording(false);
                this.stopRecording();
                break;
                
            case 'connecting':
                this.setConnectionStatus('接続中...', 'info');
                break;
        }
    }

    displayTranscription(transcription) {
        const display = document.getElementById('transcription-display');
        
        if (display.querySelector('p')) {
            display.innerHTML = '';
        }

        if (transcription.type === 'final' && transcription.itemId) {
            const partialElement = display.querySelector('.transcription-text.partial[data-item-id="' + transcription.itemId + '"]');
            if (partialElement) {
                partialElement.className = 'transcription-text final';
                partialElement.removeAttribute('data-item-id');
                const textElement = partialElement.querySelector('.partial-text');
                if (textElement) {
                    textElement.className = '';
                    textElement.textContent = transcription.text;
                }
                display.scrollTop = display.scrollHeight;
                return;
            }
        }

        const transcriptionElement = document.createElement('div');
        transcriptionElement.className = `transcription-text ${transcription.type}`;
        
        const timestampElement = document.createElement('div');
        timestampElement.className = 'timestamp';
        timestampElement.textContent = transcription.timestamp;
        
        const textElement = document.createElement('div');
        textElement.textContent = transcription.text;
        
        transcriptionElement.appendChild(timestampElement);
        transcriptionElement.appendChild(textElement);
        
        display.appendChild(transcriptionElement);
        display.scrollTop = display.scrollHeight;
    }

    addTranscriptionMessage(message, type = 'info') {
        const transcription = {
            text: message,
            type: type,
            timestamp: new Date().toLocaleTimeString()
        };
        this.displayTranscription(transcription);
    }

    startAudioLevelMonitoring() {
        this.audioLevelInterval = setInterval(() => {
            const level = this.webrtcHandler.getAudioLevel();
            this.updateAudioLevel(level);
        }, 100);
    }

    stopAudioLevelMonitoring() {
        if (this.audioLevelInterval) {
            clearInterval(this.audioLevelInterval);
            this.audioLevelInterval = null;
        }
        this.updateAudioLevel(0);
    }

    updateAudioLevel(level) {
        const audioLevelBar = document.getElementById('audio-level-bar');
        if (audioLevelBar) {
            const percentage = Math.min(level * 100, 100);
            audioLevelBar.style.width = `${percentage}%`;
        }
    }

    setConnectionStatus(message, type) {
        const statusElement = document.getElementById('connection-status');
        statusElement.textContent = message;
        statusElement.className = `status ${type}`;
    }

    setConnectButton(text, disabled) {
        const button = document.getElementById('connect-btn');
        button.textContent = text;
        button.disabled = disabled;
        
        if (text === '切断') {
            button.classList.add('disconnect');
        } else {
            button.classList.remove('disconnect');
        }
    }

    setRecordButton(text, className) {
        const button = document.getElementById('record-btn');
        button.textContent = text;
        button.className = className ? `${className}` : '';
    }

    enableRecording(enabled) {
        const button = document.getElementById('record-btn');
        button.disabled = !enabled;
    }

    showError(message) {
        console.error(message);
        this.addTranscriptionMessage(`エラー: ${message}`, 'error');
    }

    updateUI() {
        this.setConnectionStatus('未接続', 'info');
        this.setConnectButton('接続', false);
        this.setRecordButton('録音開始', '');
        this.enableRecording(false);
    }

    cleanup() {
        this.stopRecording();
        if (this.isConnected) {
            this.webrtcHandler.disconnect();
        }
        this.stopAudioLevelMonitoring();
    }

    exportTranscription() {
        if (this.transcriptionHistory.length === 0) {
            this.showError('エクスポートするデータがありません。');
            return;
        }

        const exportData = {
            timestamp: new Date().toISOString(),
            transcriptions: this.transcriptionHistory.filter(t => t.type === 'final')
        };

        const dataStr = JSON.stringify(exportData, null, 2);
        const dataBlob = new Blob([dataStr], {type: 'application/json'});
        
        const link = document.createElement('a');
        link.href = URL.createObjectURL(dataBlob);
        link.download = `transcription_${new Date().toISOString().split('T')[0]}.json`;
        link.click();
    }

    clearTranscription() {
        this.transcriptionHistory = [];
        const display = document.getElementById('transcription-display');
        display.innerHTML = '<p>文字起こし履歴をクリアしました。</p>';
    }
}

const app = new RealtimeTranscriptionApp();

document.addEventListener('DOMContentLoaded', () => {
    console.log('OpenAI Realtime Transcription App initialized');
});