class ConfigManager {
    constructor() {
        this.apiKey = null;
        this.init();
    }

    init() {
        this.loadApiKey();
        this.updateApiKeyDisplay();
    }

    saveApiKey() {
        const apiKeyInput = document.getElementById('api-key-input');
        const apiKey = apiKeyInput.value.trim();
        
        if (!apiKey) {
            this.showStatus('APIキーを入力してください', 'error');
            return false;
        }
        
        if (!apiKey.startsWith('sk-')) {
            this.showStatus('OpenAI APIキーは "sk-" で始まる必要があります', 'error');
            return false;
        }
        
        try {
            localStorage.setItem('openai_api_key', apiKey);
            this.apiKey = apiKey;
            apiKeyInput.value = '';
            this.showStatus('APIキーが保存されました', 'success');
            this.updateApiKeyDisplay();
            return true;
        } catch (error) {
            this.showStatus('APIキーの保存に失敗しました', 'error');
            return false;
        }
    }

    loadApiKey() {
        try {
            const savedKey = localStorage.getItem('openai_api_key');
            if (savedKey) {
                this.apiKey = savedKey;
                return true;
            }
        } catch (error) {
            console.error('Failed to load API key:', error);
        }
        return false;
    }

    getApiKey() {
        return this.apiKey;
    }

    hasApiKey() {
        return !!this.apiKey;
    }

    clearApiKey() {
        try {
            localStorage.removeItem('openai_api_key');
            this.apiKey = null;
            this.updateApiKeyDisplay();
            this.showStatus('APIキーが削除されました', 'success');
        } catch (error) {
            this.showStatus('APIキーの削除に失敗しました', 'error');
        }
    }

    updateApiKeyDisplay() {
        const statusElement = document.getElementById('api-key-status');
        if (this.hasApiKey()) {
            const maskedKey = this.apiKey.substring(0, 7) + '...';
            statusElement.textContent = `設定済み: ${maskedKey}`;
            statusElement.className = 'status success';
            
            const clearBtn = document.createElement('button');
            clearBtn.textContent = '削除';
            clearBtn.onclick = () => this.clearApiKey();
            clearBtn.style.marginLeft = '10px';
            statusElement.appendChild(clearBtn);
        } else {
            statusElement.textContent = 'APIキーが設定されていません';
            statusElement.className = 'status error';
        }
    }

    showStatus(message, type) {
        const statusElement = document.getElementById('api-key-status');
        statusElement.textContent = message;
        statusElement.className = `status ${type}`;
        
        setTimeout(() => {
            this.updateApiKeyDisplay();
        }, 3000);
    }

    validateApiKey() {
        if (!this.hasApiKey()) {
            throw new Error('APIキーが設定されていません。設定してください。');
        }
        return this.apiKey;
    }
}

const configManager = new ConfigManager();