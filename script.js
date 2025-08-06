class MusicBank {
    constructor() {
        this.apiKey = localStorage.getItem('geminiApiKey') || '';
        this.history = JSON.parse(localStorage.getItem('musicHistory')) || [];
        
        this.initializeElements();
        this.bindEvents();
        this.loadApiKey();
        this.renderHistory();
    }

    initializeElements() {
        // API 관련 요소들
        this.apiKeyInput = document.getElementById('apiKeyInput');
        this.saveApiBtn = document.getElementById('saveApiBtn');
        
        // 입력 요소들
        this.topicInput = document.getElementById('topicInput');
        this.genreSelect = document.getElementById('genreSelect');
        this.moodSelect = document.getElementById('moodSelect');
        this.generateBtn = document.getElementById('generateBtn');
        
        // 결과 요소들
        this.resultSection = document.getElementById('resultSection');
        this.lyricsOutput = document.getElementById('lyricsOutput');
        this.styleOutput = document.getElementById('styleOutput');
        this.copyBtn = document.getElementById('copyBtn');
        
        // 히스토리 요소들
        this.historyList = document.getElementById('historyList');
    }

    bindEvents() {
        // API 키 저장
        this.saveApiBtn.addEventListener('click', () => this.saveApiKey());
        
        // 가사 생성
        this.generateBtn.addEventListener('click', () => this.generateLyrics());
        
        // 복사하기
        this.copyBtn.addEventListener('click', () => this.copyToClipboard());
        
        // Enter 키로 가사 생성
        this.topicInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && e.ctrlKey) {
                this.generateLyrics();
            }
        });
    }

    loadApiKey() {
        if (this.apiKey) {
            this.apiKeyInput.value = this.apiKey;
        }
    }

    saveApiKey() {
        const apiKey = this.apiKeyInput.value.trim();
        if (!apiKey) {
            this.showMessage('API 키를 입력해주세요.', 'error');
            return;
        }

        this.apiKey = apiKey;
        localStorage.setItem('geminiApiKey', apiKey);
        this.showMessage('API 키가 저장되었습니다!', 'success');
    }

    async generateLyrics() {
        const topic = this.topicInput.value.trim();
        const genre = this.genreSelect.value;
        const mood = this.moodSelect.value;

        if (!topic) {
            this.showMessage('주제나 내용을 입력해주세요.', 'error');
            return;
        }

        if (!this.apiKey) {
            this.showMessage('먼저 API 키를 저장해주세요.', 'error');
            return;
        }

        this.setLoading(true);

        try {
            const prompt = this.createPrompt(topic, genre, mood);
            const response = await this.callGeminiAPI(prompt);
            
            if (response) {
                this.displayResult(response, topic);
                this.saveToHistory(topic, response);
            }
        } catch (error) {
            console.error('가사 생성 오류:', error);
            this.showMessage('가사 생성 중 오류가 발생했습니다. API 키를 확인해주세요.', 'error');
        } finally {
            this.setLoading(false);
        }
    }

    createPrompt(topic, genre, mood) {
        let prompt = `다음 주제를 바탕으로 한국어 노래 가사를 작성해주세요.

주제: ${topic}

요구사항:
1. 한국어로 가사를 작성해주세요
2. SUNO AI에서 사용할 수 있도록 가사와 음악 스타일을 분리해서 제공해주세요
3. 가사는 2-3절 정도로 작성해주세요
4. 각 절은 4-6줄 정도로 작성해주세요
5. 후렴구(코러스)를 포함해주세요

출력 형식:
=== 가사 ===
[Verse 1]
(가사 내용)

[Chorus]
(후렴구 내용)

[Verse 2]
(가사 내용)

[Chorus]
(후렴구 내용)

=== 음악 스타일 ===
장르: (추천 장르)
분위기: (추천 분위기)
템포: (추천 템포)
악기: (추천 악기 구성)
특징: (추가 음악적 특징)

위 형식으로 정확히 출력해주세요.`;

        if (genre) {
            prompt += `\n\n선택된 장르: ${genre}`;
        }
        if (mood) {
            prompt += `\n\n선택된 분위기: ${mood}`;
        }

        return prompt;
    }

    async callGeminiAPI(prompt) {
        const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-05-20:generateContent';
        
        const requestBody = {
            contents: [{
                parts: [{
                    text: prompt
                }]
            }],
            generationConfig: {
                temperature: 0.8,
                topK: 40,
                topP: 0.95,
                maxOutputTokens: 2048
            }
        };

        try {
            const response = await fetch(`${url}?key=${this.apiKey}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(requestBody)
            });

            if (!response.ok) {
                throw new Error(`API 호출 실패: ${response.status}`);
            }

            const data = await response.json();
            
            if (data.candidates && data.candidates[0] && data.candidates[0].content) {
                return data.candidates[0].content.parts[0].text;
            } else {
                throw new Error('API 응답 형식이 올바르지 않습니다.');
            }
        } catch (error) {
            throw error;
        }
    }

    displayResult(response, topic) {
        // 응답을 가사와 스타일로 분리
        const parts = response.split('===');
        let lyrics = '';
        let style = '';

        for (let i =0; i < parts.length; i++) {
            const part = parts[i].trim();
            if (part.includes('가사')) {
                lyrics = parts[i + 1] || '';
            } else if (part.includes('음악 스타일')) {
                style = parts[i + 1] || '';
            }
        }

        // 가사 출력
        this.lyricsOutput.innerHTML = `
            <h4>🎵 가사</h4>
            <pre>${this.escapeHtml(lyrics.trim())}</pre>
        `;

        // 스타일 출력
        this.styleOutput.innerHTML = `
            <h4>🎼 음악 스타일</h4>
            <pre>${this.escapeHtml(style.trim())}</pre>
        `;

        // 결과 섹션 표시
        this.resultSection.classList.remove('hidden');
        this.resultSection.scrollIntoView({ behavior: 'smooth' });
    }

    saveToHistory(topic, response) {
        const historyItem = {
            id: Date.now(),
            topic: topic,
            response: response,
            timestamp: new Date().toISOString()
        };

        this.history.unshift(historyItem);
        
        // 최대 10개까지만 저장
        if (this.history.length > 10) {
            this.history = this.history.slice(0, 10);
        }

        localStorage.setItem('musicHistory', JSON.stringify(this.history));
        this.renderHistory();
    }

    renderHistory() {
        if (this.history.length === 0) {
            this.historyList.innerHTML = '<p style="text-align: center; color: #666; padding: 20px;">아직 생성된 가사가 없습니다.</p>';
            return;
        }

        this.historyList.innerHTML = this.history.map(item => {
            const date = new Date(item.timestamp);
            const formattedDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
            
            return `
                <div class="history-item" onclick="musicBank.loadFromHistory(${item.id})">
                    <h4>${this.escapeHtml(item.topic.substring(0, 50))}${item.topic.length > 50 ? '...' : ''}</h4>
                    <p class="timestamp">${formattedDate}</p>
                </div>
            `;
        }).join('');
    }

    loadFromHistory(id) {
        const item = this.history.find(h => h.id === id);
        if (item) {
            this.topicInput.value = item.topic;
            this.displayResult(item.response, item.topic);
        }
    }

    async copyToClipboard() {
        const lyricsText = this.lyricsOutput.querySelector('pre')?.textContent || '';
        const styleText = this.styleOutput.querySelector('pre')?.textContent || '';
        
        const fullText = `=== 가사 ===\n${lyricsText}\n\n=== 음악 스타일 ===\n${styleText}`;
        
        try {
            await navigator.clipboard.writeText(fullText);
            this.showMessage('클립보드에 복사되었습니다!', 'success');
        } catch (error) {
            // 폴백: 텍스트 영역을 사용한 복사
            const textArea = document.createElement('textarea');
            textArea.value = fullText;
            document.body.appendChild(textArea);
            textArea.select();
            document.execCommand('copy');
            document.body.removeChild(textArea);
            this.showMessage('클립보드에 복사되었습니다!', 'success');
        }
    }

    setLoading(isLoading) {
        const btnText = this.generateBtn.querySelector('.btn-text');
        const loadingText = this.generateBtn.querySelector('.loading-text');
        
        if (isLoading) {
            this.generateBtn.disabled = true;
            btnText.classList.add('hidden');
            loadingText.classList.remove('hidden');
        } else {
            this.generateBtn.disabled = false;
            btnText.classList.remove('hidden');
            loadingText.classList.add('hidden');
        }
    }

    showMessage(message, type) {
        // 기존 메시지 제거
        const existingMessage = document.querySelector('.message');
        if (existingMessage) {
            existingMessage.remove();
        }

        // 새 메시지 생성
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${type}`;
        messageDiv.textContent = message;

        // 메시지 삽입
        const container = document.querySelector('.container');
        container.insertBefore(messageDiv, container.firstChild);

        // 3초 후 자동 제거
        setTimeout(() => {
            if (messageDiv.parentNode) {
                messageDiv.remove();
            }
        }, 3000);
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// 앱 초기화
let musicBank;
document.addEventListener('DOMContentLoaded', () => {
    musicBank = new MusicBank();
}); 