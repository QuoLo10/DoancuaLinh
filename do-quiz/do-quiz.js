// JavaScript xử lý logic làm bài Quiz tương tác - QuoQizz

document.addEventListener('DOMContentLoaded', () => {
    // State variables
    let studentQuiz = {};
    let originalQuestions = [];
    let currentQuestionIndex = 0;
    let studentScore = 0;
    let studentTfAnswers = [];
    let quizReviewData = [];
    let isRedemptionMode = false;
    
    // Timer variables
    let timerInterval = null;
    let timeRemaining = 0;
    let timerPaused = false;
    let quizStartTime = null;

    // DOM Elements
    const get = (id) => document.getElementById(id);
    
    const quizUploadArea = get('quizUploadArea');
    const quizFileInput = get('quizFileInput');
    const quizLinkInput = get('quizLinkInput');
    const loadQuizFromLinkBtn = get('loadQuizFromLinkBtn');
    const linkErrorMsg = get('linkErrorMsg');
    
    const quizPlayArea = get('quizPlayArea');
    const quizIntroOverlay = get('quizIntroOverlay');
    const quizIntroTitle = get('quizIntroTitle');
    const quizIntroQuestionCount = get('quizIntroQuestionCount');
    const quizIntroShuffle = get('quizIntroShuffle');
    const quizIntroAutoAdvance = get('quizIntroAutoAdvance');
    const quizIntroTimer = get('quizIntroTimer');
    const quizIntroTimerText = get('quizIntroTimerText');
    const quizIntroStartBtn = get('quizIntroStartBtn');
    const quizIntroCancelBtn = get('quizIntroCancelBtn');
    
    const quizTitle = get('quizTitle');
    const quizProgress = get('quizProgress');
    const quizTimer = get('quizTimer');
    const timerDisplay = get('timerDisplay');
    const timerPauseBtn = get('timerPauseBtn');
    const quizScoreDisplay = get('quizScoreDisplay');
    
    const quizQuestionText = get('quizQuestionText');
    const studentDragIconsTop = get('studentDragIconsTop');
    const quizOptionsContainer = get('quizOptionsContainer');
    const actionBtn = get('action-btn');
    const quizFeedback = get('quizFeedback');
    
    const quizResultsArea = get('quizResultsArea');
    const quizScore = get('quizScore');
    const quizPercentage = get('quizPercentage');
    const quizEvaluation = get('quizEvaluation');
    const redemptionQuizBtn = get('redemptionQuizBtn');
    const restartQuizBtn = get('restart-quiz-btn');
    const loadAnotherQuizBtn = get('load-another-quiz-btn');
    const quizReviewContainer = get('quizReviewContainer');

    // Drag-and-drop state
    let draggedIcon = null;

    // --- Helper Functions ---
    const sanitizeInput = (str) => {
        if (typeof str !== 'string') return '';
        return str
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;')
            .trim();
    };

    const escapeHTML = (str) => sanitizeInput(String(str || ''));

    function shuffleArray(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [array[i], array[j]] = [array[j], array[i]];
        }
    }

    // --- Validation ---
    function validateQuizPayload(rawQuiz) {
        if (!rawQuiz || typeof rawQuiz !== 'object') {
            throw new Error('Tệp không đúng định dạng quiz.');
        }

        const title = sanitizeInput(rawQuiz.title || 'Bài Quiz Mới');
        const settings = {
            shuffleQuestions: !!(rawQuiz.settings && rawQuiz.settings.shuffleQuestions),
            shuffleAnswers: !!(rawQuiz.settings && rawQuiz.settings.shuffleAnswers),
            autoAdvance: rawQuiz.settings && 'autoAdvance' in rawQuiz.settings ? !!rawQuiz.settings.autoAdvance : true,
            soundEnabled: rawQuiz.settings && 'soundEnabled' in rawQuiz.settings ? !!rawQuiz.settings.soundEnabled : true,
            timerEnabled: !!(rawQuiz.settings && rawQuiz.settings.timerEnabled),
            timerDuration: rawQuiz.settings && rawQuiz.settings.timerDuration ? parseInt(rawQuiz.settings.timerDuration) || 10 : 10
        };

        if (!Array.isArray(rawQuiz.questions) || rawQuiz.questions.length === 0) {
            throw new Error('Tệp quiz không có câu hỏi nào.');
        }

        const normalizedQuestions = rawQuiz.questions.map((q, idx) => {
            const base = q || {};
            const question = {
                id: Number(base.id) || Date.now() + idx,
                text: sanitizeInput(base.text || ''),
                type: base.type === 'truefalse' ? 'truefalse' : 'multiple',
                answers: [],
                correctAnswer: 0,
                answerStates: []
            };

            if (!Array.isArray(base.answers) || base.answers.length === 0) {
                throw new Error(`Câu hỏi số ${idx + 1} thiếu danh sách đáp án.`);
            }

            question.answers = base.answers.map(ans => sanitizeInput(ans)).filter(Boolean);

            if (question.type === 'multiple') {
                const correct = Number(base.correctAnswer);
                if (Number.isNaN(correct) || correct < 0 || correct >= question.answers.length) {
                    throw new Error(`Vị trí đáp án đúng ở câu hỏi số ${idx + 1} không hợp lệ.`);
                }
                question.correctAnswer = correct;
            } else {
                if (!Array.isArray(base.answerStates) || base.answerStates.length !== base.answers.length) {
                    throw new Error(`Mệnh đề Đúng/Sai ở câu hỏi số ${idx + 1} thiếu trạng thái đáp án.`);
                }
                question.answerStates = base.answerStates.map(state => {
                    return state === true || state === 'true' || state === 1;
                });
            }

            return question;
        });

        return { title, settings, questions: normalizedQuestions, category: rawQuiz.category || '' };
    }

    // --- Loading Handlers ---
    function handleLoadedQuiz(validatedQuiz, showIntro = true) {
        studentQuiz = validatedQuiz;
        originalQuestions = JSON.parse(JSON.stringify(validatedQuiz.questions));
        currentQuestionIndex = 0;
        studentScore = 0;
        quizReviewData = [];
        isRedemptionMode = false;
        
        // Setup play area elements
        quizUploadArea.classList.add('hidden');
        quizResultsArea.classList.add('hidden');
        quizPlayArea.classList.remove('hidden');
        document.body.classList.add('quiz-active');
        quizTitle.textContent = studentQuiz.title;
        updateScoreDisplay();

        if (showIntro) {
            showQuizIntroCard();
        } else {
            startQuiz();
        }
    }

    // --- File Upload ---
    quizFileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const parsed = JSON.parse(event.target.result);
                const validatedQuiz = validateQuizPayload(parsed);
                handleLoadedQuiz(validatedQuiz, true);
            } catch (err) {
                alert('Lỗi: Tệp JSON đề bài không hợp lệ.\nChi tiết: ' + err.message);
                console.error(err);
            }
            e.target.value = ''; // Reset input
        };
        reader.readAsText(file);
    });

    // --- Link Load (Mock / LZString / dpaste decoder fallback) ---
    if (loadQuizFromLinkBtn) {
        loadQuizFromLinkBtn.addEventListener('click', () => {
            const linkUrl = quizLinkInput.value.trim();
            if (!linkUrl) {
                showLinkError('Vui lòng nhập hoặc dán đường dẫn đề thi!');
                return;
            }

            linkErrorMsg.style.display = 'none';
            loadQuizFromLinkBtn.disabled = true;
            loadQuizFromLinkBtn.textContent = 'Đang tải...';

            // Simulate link parsing or load demo if matching specific keywords
            setTimeout(() => {
                if (linkUrl.toLowerCase().includes('demo') || linkUrl.includes('quiz-demo')) {
                    fetch('./quiz-demo.json')
                        .then(res => {
                            if (!res.ok) throw new Error();
                            return res.json();
                        })
                        .then(data => {
                            const validated = validateQuizPayload(data);
                            handleLoadedQuiz(validated, true);
                            quizLinkInput.value = '';
                        })
                        .catch(() => {
                            showLinkError('Không thể tải tệp demo mẫu. Vui lòng kiểm tra lại!');
                        })
                        .finally(() => {
                            loadQuizFromLinkBtn.disabled = false;
                            loadQuizFromLinkBtn.textContent = 'Tải đề bài';
                        });
                } else {
                    showLinkError('Không thể giải mã đường dẫn này. Hãy sử dụng tệp đề bài JSON trực tiếp hoặc gõ "demo" để chạy thử!');
                    loadQuizFromLinkBtn.disabled = false;
                    loadQuizFromLinkBtn.textContent = 'Tải đề bài';
                }
            }, 1000);
        });
    }

    function showLinkError(msg) {
        if (linkErrorMsg) {
            linkErrorMsg.textContent = '❌ ' + msg;
            linkErrorMsg.style.display = 'block';
        }
    }

    // --- Intro Card Overlay ---
    function showQuizIntroCard() {
        if (!quizIntroOverlay) return;
        
        const totalQ = (studentQuiz.questions || []).length;
        const settings = studentQuiz.settings || {};
        const shuffleQ = settings.shuffleQuestions ? 'Có' : 'Không';
        const shuffleA = settings.shuffleAnswers ? 'Có' : 'Không';
        const autoAdvance = settings.autoAdvance ? 'Tự động' : 'Thủ công';

        if (quizIntroTitle) quizIntroTitle.textContent = studentQuiz.title;
        if (quizIntroQuestionCount) quizIntroQuestionCount.textContent = `${totalQ} câu hỏi`;
        if (quizIntroShuffle) quizIntroShuffle.textContent = `Xáo trộn: Câu hỏi (${shuffleQ}), Đáp án (${shuffleA})`;
        if (quizIntroAutoAdvance) quizIntroAutoAdvance.textContent = `Chuyển câu: ${autoAdvance}`;

        if (settings.timerEnabled && quizIntroTimer && quizIntroTimerText) {
            quizIntroTimer.classList.remove('hidden');
            quizIntroTimerText.textContent = `Giới hạn thời gian: ${settings.timerDuration} phút`;
        } else if (quizIntroTimer) {
            quizIntroTimer.classList.add('hidden');
        }

        quizIntroOverlay.classList.remove('hidden');
    }

    if (quizIntroStartBtn) {
        quizIntroStartBtn.addEventListener('click', () => {
            if (quizIntroOverlay) quizIntroOverlay.classList.add('hidden');
            startQuiz();
        });
    }

    if (quizIntroCancelBtn) {
        quizIntroCancelBtn.addEventListener('click', () => {
            if (quizIntroOverlay) quizIntroOverlay.classList.add('hidden');
            quizPlayArea.classList.add('hidden');
            document.body.classList.remove('quiz-active');
            quizUploadArea.classList.remove('hidden');
        });
    }

    // --- Quiz Core Execution ---
    function startQuiz() {
        isRedemptionMode = false;
        studentQuiz.questions = JSON.parse(JSON.stringify(originalQuestions));
        currentQuestionIndex = 0;
        studentScore = 0;
        quizReviewData = [];
        quizStartTime = Date.now();

        // Shuffler
        if (studentQuiz.settings && studentQuiz.settings.shuffleQuestions) {
            shuffleArray(studentQuiz.questions);
        }

        // Timer
        if (studentQuiz.settings && studentQuiz.settings.timerEnabled) {
            startTimer(studentQuiz.settings.timerDuration || 10);
        } else {
            stopTimer();
        }

        updateScoreDisplay();
        renderStudentQuestion();
    }

    function updateScoreDisplay() {
        if (quizScoreDisplay) {
            quizScoreDisplay.textContent = studentScore;
        }
    }

    function renderStudentQuestion() {
        quizFeedback.textContent = '';
        quizFeedback.style.opacity = '0';
        actionBtn.classList.add('hidden');
        
        const question = studentQuiz.questions[currentQuestionIndex];
        const progressText = isRedemptionMode ?
            `Gỡ điểm: Câu ${currentQuestionIndex + 1}/${studentQuiz.questions.length}` :
            `Câu ${currentQuestionIndex + 1}/${originalQuestions.length}`;
            
        if (quizProgress) quizProgress.textContent = progressText;
        if (quizQuestionText) quizQuestionText.textContent = question.text;
        
        quizOptionsContainer.innerHTML = '';
        studentDragIconsTop.classList.add('hidden');

        const shouldShuffleAnswers = studentQuiz.settings && studentQuiz.settings.shuffleAnswers;

        if (question.type === 'multiple') {
            quizOptionsContainer.className = 'quiz-options';
            let answerOptions = question.answers.map((ans, idx) => ({ text: ans, isCorrect: idx === question.correctAnswer }));
            
            if (shouldShuffleAnswers) {
                shuffleArray(answerOptions);
            }

            answerOptions.forEach((opt, displayIdx) => {
                const btn = document.createElement('button');
                btn.className = 'quiz-option-btn';
                btn.textContent = opt.text;
                btn.dataset.isCorrect = opt.isCorrect;
                btn.onclick = handleMcqAnswer;
                quizOptionsContainer.appendChild(btn);
            });
        } else {
            // True / False mode
            quizOptionsContainer.className = 'quiz-tf-options';
            studentDragIconsTop.classList.remove('hidden');
            
            let tfOptions = question.answers.map((ans, idx) => ({ text: ans, correctState: question.answerStates[idx] }));
            if (shouldShuffleAnswers) {
                shuffleArray(tfOptions);
            }

            studentTfAnswers = new Array(tfOptions.length).fill(null);

            tfOptions.forEach((opt, idx) => {
                const div = document.createElement('div');
                div.className = 'quiz-tf-item';
                div.innerHTML = `<span>${opt.text}</span><div class="tf-drop-zone" data-index="${idx}">?</div>`;
                div.dataset.correctState = opt.correctState;
                quizOptionsContainer.appendChild(div);
            });

            setupStudentDragAndDrop();

            actionBtn.textContent = 'Kiểm tra đáp án';
            actionBtn.classList.remove('hidden');
            actionBtn.onclick = checkTfAnswer;
        }
    }

    // --- MCQ Answer Click ---
    function handleMcqAnswer(e) {
        const btn = e.target.closest('.quiz-option-btn');
        const isCorrect = btn.dataset.isCorrect === 'true';

        // Block other clicks
        Array.from(quizOptionsContainer.children).forEach(b => b.disabled = true);

        if (!isRedemptionMode) {
            quizReviewData.push({
                question: studentQuiz.questions[currentQuestionIndex],
                studentAnswer: btn.textContent,
                isCorrect: isCorrect
            });
            if (isCorrect) {
                studentScore++;
                updateScoreDisplay();
            }
        }

        // Apply visual classes
        btn.classList.add(isCorrect ? 'correct' : 'incorrect');
        if (!isCorrect) {
            const correctBtn = Array.from(quizOptionsContainer.children).find(b => b.dataset.isCorrect === 'true');
            if (correctBtn) correctBtn.classList.add('correct');
        }

        // Animated feedback
        showFeedback(isCorrect ? 'CHÍNH XÁC! 🎉' : 'SAI MẤT RỒI! 😢', isCorrect ? '#10b981' : 'crimson');

        // Auto advance or manual Next
        const autoAdvance = studentQuiz.settings && studentQuiz.settings.autoAdvance;
        if (autoAdvance) {
            actionBtn.classList.add('hidden');
            setTimeout(nextQuestion, 1800);
        } else {
            actionBtn.textContent = 'Câu tiếp theo ➡️';
            actionBtn.classList.remove('hidden');
            actionBtn.onclick = nextQuestion;
        }
    }

    // --- True/False Drag-and-Drop ---
    function setupStudentDragAndDrop() {
        const dragIcons = studentDragIconsTop.querySelectorAll('.drag-icon');
        const dropZones = quizOptionsContainer.querySelectorAll('.tf-drop-zone');

        dragIcons.forEach(icon => {
            icon.addEventListener('dragstart', (e) => {
                draggedIcon = icon;
                icon.style.opacity = '0.5';
            });
            icon.addEventListener('dragend', () => {
                draggedIcon = null;
                icon.style.opacity = '1';
            });
        });

        dropZones.forEach(zone => {
            zone.addEventListener('dragover', (e) => {
                e.preventDefault();
                if (!zone.classList.contains('has-answer')) {
                    zone.classList.add('drag-over');
                }
            });

            zone.addEventListener('dragleave', () => {
                zone.classList.remove('drag-over');
            });

            zone.addEventListener('drop', (e) => {
                e.preventDefault();
                zone.classList.remove('drag-over');
                if (draggedIcon) {
                    const ansValue = draggedIcon.dataset.answer === 'true';
                    fillDropZone(zone, ansValue);
                    studentTfAnswers[parseInt(zone.dataset.index)] = ansValue;
                }
            });

            // Tap-to-clear
            zone.addEventListener('click', () => {
                if (zone.classList.contains('has-answer')) {
                    resetDropZone(zone);
                }
            });
        });

        // Touch device mapping (support mobile drag & drop)
        let touchOriginal = null;
        let touchClone = null;

        dragIcons.forEach(icon => {
            icon.addEventListener('touchstart', (e) => {
                touchOriginal = icon;
                touchClone = icon.cloneNode(true);
                touchClone.style.position = 'fixed';
                touchClone.style.pointerEvents = 'none';
                touchClone.style.zIndex = '1000';
                touchClone.style.opacity = '0.8';
                
                const touch = e.touches[0];
                touchClone.style.left = `${touch.clientX - 45}px`;
                touchClone.style.top = `${touch.clientY - 21}px`;
                document.body.appendChild(touchClone);
                touchOriginal.style.opacity = '0.4';
            }, { passive: true });
        });

        document.body.addEventListener('touchmove', (e) => {
            if (!touchClone) return;
            const touch = e.touches[0];
            touchClone.style.left = `${touch.clientX - 45}px`;
            touchClone.style.top = `${touch.clientY - 21}px`;

            dropZones.forEach(zone => zone.classList.remove('drag-over'));
            const elem = document.elementFromPoint(touch.clientX, touch.clientY);
            if (elem && elem.classList.contains('tf-drop-zone') && !elem.classList.contains('has-answer')) {
                elem.classList.add('drag-over');
            }
        }, { passive: false });

        document.body.addEventListener('touchend', (e) => {
            if (!touchClone) return;
            const touch = e.changedTouches[0];
            const elem = document.elementFromPoint(touch.clientX, touch.clientY);
            
            if (elem && elem.classList.contains('tf-drop-zone') && !elem.classList.contains('has-answer')) {
                const ansValue = touchOriginal.dataset.answer === 'true';
                fillDropZone(elem, ansValue);
                studentTfAnswers[parseInt(elem.dataset.index)] = ansValue;
            }

            if (touchClone) touchClone.remove();
            if (touchOriginal) touchOriginal.style.opacity = '1';
            
            touchClone = null;
            touchOriginal = null;
            dropZones.forEach(zone => zone.classList.remove('drag-over'));
        });
    }

    function fillDropZone(zone, answer) {
        zone.textContent = answer ? 'O' : 'X';
        zone.classList.add('has-answer', 'filled');
        zone.style.backgroundColor = answer ? '#10b981' : 'crimson';
        zone.style.borderColor = answer ? '#10b981' : 'crimson';
        zone.style.color = 'white';
        zone.style.borderStyle = 'solid';
    }

    function resetDropZone(zone) {
        zone.textContent = '?';
        zone.classList.remove('has-answer', 'filled', 'correct-answer', 'incorrect-answer');
        zone.style.backgroundColor = '';
        zone.style.borderColor = '';
        zone.style.color = '';
        zone.style.borderStyle = 'dashed';
        studentTfAnswers[parseInt(zone.dataset.index)] = null;
    }

    // --- Check True/False Answer ---
    function checkTfAnswer() {
        // Validation check: Make sure all slots are filled
        if (studentTfAnswers.includes(null)) {
            alert('Vui lòng kéo thả nhãn Đúng/Sai vào tất cả các mệnh đề!');
            return;
        }

        studentDragIconsTop.classList.add('hidden');
        actionBtn.classList.add('hidden');

        let allCorrect = true;
        const tfItems = quizOptionsContainer.querySelectorAll('.quiz-tf-item');

        tfItems.forEach((item, idx) => {
            const zone = item.querySelector('.tf-drop-zone');
            const isStudentCorrect = String(studentTfAnswers[idx]) === item.dataset.correctState;
            
            if (!isStudentCorrect) {
                allCorrect = false;
            }
            zone.classList.add(isStudentCorrect ? 'correct-answer' : 'incorrect-answer');
        });

        if (!isRedemptionMode) {
            quizReviewData.push({
                question: studentQuiz.questions[currentQuestionIndex],
                studentAnswer: [...studentTfAnswers],
                isCorrect: allCorrect
            });
            if (allCorrect) {
                studentScore++;
                updateScoreDisplay();
            }
        }

        showFeedback(allCorrect ? 'CHÍNH XÁC! 🎉' : 'CHƯA ĐÚNG HẾT! 😢', allCorrect ? '#10b981' : 'crimson');

        const autoAdvance = studentQuiz.settings && studentQuiz.settings.autoAdvance;
        if (autoAdvance) {
            setTimeout(nextQuestion, 1800);
        } else {
            actionBtn.textContent = 'Câu tiếp theo ➡️';
            actionBtn.classList.remove('hidden');
            actionBtn.onclick = nextQuestion;
        }
    }

    // --- Next Question ---
    function nextQuestion() {
        currentQuestionIndex++;
        if (currentQuestionIndex < studentQuiz.questions.length) {
            renderStudentQuestion();
        } else {
            finishQuiz();
        }
    }

    // --- Feedback Display ---
    function showFeedback(text, color) {
        if (!quizFeedback) return;
        quizFeedback.textContent = text;
        quizFeedback.style.color = color;
        quizFeedback.style.animation = 'none';
        // Force reflow
        void quizFeedback.offsetWidth;
        quizFeedback.style.animation = 'floatUp 1.8s ease-in-out forwards';
    }

    // --- Timer Controls ---
    function startTimer(minutes) {
        stopTimer();
        timeRemaining = minutes * 60;
        timerPaused = false;
        updateTimerDisplay();
        if (quizTimer) quizTimer.classList.remove('hidden');

        timerInterval = setInterval(() => {
            if (!timerPaused) {
                timeRemaining--;
                updateTimerDisplay();

                if (timerDisplay) {
                    if (timeRemaining <= 60 && timeRemaining > 10) {
                        timerDisplay.className = 'timer-display warning';
                    } else if (timeRemaining <= 10 && timeRemaining > 0) {
                        timerDisplay.className = 'timer-display danger';
                    }
                }

                if (timeRemaining <= 0) {
                    clearInterval(timerInterval);
                    alert('⏱️ Hết giờ làm bài! Hệ thống tự động nộp bài.');
                    finishQuiz();
                }
            }
        }, 1000);
    }

    function updateTimerDisplay() {
        if (!timerDisplay) return;
        const mins = Math.floor(timeRemaining / 60);
        const secs = timeRemaining % 60;
        timerDisplay.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }

    if (timerPauseBtn) {
        timerPauseBtn.addEventListener('click', () => {
            timerPaused = !timerPaused;
            timerPauseBtn.textContent = timerPaused ? '▶️' : '⏸️';
        });
    }

    function stopTimer() {
        if (timerInterval) {
            clearInterval(timerInterval);
            timerInterval = null;
        }
        if (quizTimer) quizTimer.classList.add('hidden');
        if (timerDisplay) timerDisplay.className = 'timer-display';
    }

    // --- Finish & Results View ---
    function finishQuiz() {
        stopTimer();
        quizPlayArea.classList.add('hidden');
        document.body.classList.remove('quiz-active');
        quizResultsArea.classList.remove('hidden');

        const totalQuestions = originalQuestions.length;
        const percentage = totalQuestions > 0 ? Math.round((studentScore / totalQuestions) * 100) : 0;
        
        if (quizScore) quizScore.textContent = `Điểm của bạn: ${studentScore} / ${totalQuestions}`;
        if (quizPercentage) quizPercentage.textContent = `Tỷ lệ chính xác: ${percentage}%`;

        // Evaluation text
        let evalText = 'Cần cố gắng thêm! 📖';
        if (percentage === 100) {
            evalText = 'Hoàn hảo! 🎉';
            createConfetti();
        } else if (percentage >= 80) {
            evalText = 'Xuất sắc! ✨';
            createConfetti();
        } else if (percentage >= 50) {
            evalText = 'Khá tốt! 👍';
        }
        if (quizEvaluation) quizEvaluation.textContent = `Kết quả: ${evalText}`;

        // Redemption Mode Button Visibility
        const incorrectCount = quizReviewData.filter(r => !r.isCorrect).length;
        if (!isRedemptionMode && incorrectCount > 0) {
            redemptionQuizBtn.classList.remove('hidden');
        } else {
            redemptionQuizBtn.classList.add('hidden');
        }

        // Render Review Panel
        renderReviewPanel();
    }

    function renderReviewPanel() {
        if (!quizReviewContainer) return;
        
        let html = '<h3>🔍 Xem lại bài làm</h3>';
        originalQuestions.forEach((q, idx) => {
            const review = quizReviewData.find(r => r.question.id === q.id);
            if (!review) return;

            html += `
                <div class="review-question-item">
                    <p class="review-question-title">${idx + 1}. ${escapeHTML(review.question.text)}</p>
                    <ul class="review-options-list">
            `;

            if (review.question.type === 'multiple') {
                const correctText = review.question.answers[review.question.correctAnswer];
                review.question.answers.forEach(ans => {
                    const isCorrect = ans === correctText;
                    const isStudentChoice = ans === review.studentAnswer;
                    
                    let classes = '';
                    if (isCorrect) classes += ' correct-answer';
                    if (isStudentChoice) classes += ' student-choice';

                    let icon = '';
                    if (isStudentChoice) {
                        icon = isCorrect ? '<span class="review-icon correct">✓</span>' : '<span class="review-icon incorrect">✗</span>';
                    } else if (isCorrect) {
                        icon = '<span class="review-icon correct">✓</span>';
                    }

                    html += `<li class="${classes}">${escapeHTML(ans)} ${icon}</li>`;
                });
            } else {
                // T/F Review
                review.question.answers.forEach((ans, i) => {
                    const studentAns = review.studentAnswer[i];
                    const correctAns = review.question.answerStates[i];
                    
                    const studentIcon = studentAns === true ? 'O' : (studentAns === false ? 'X' : '?');
                    const correctIcon = correctAns === true ? 'O' : (correctAns === false ? 'X' : '?');
                    const isMatch = studentAns === correctAns;
                    const icon = isMatch ? '<span class="review-icon correct">✓</span>' : '<span class="review-icon incorrect">✗</span>';

                    html += `
                        <li>
                            <span>${escapeHTML(ans)}</span>
                            <span>(Bạn chọn: ${studentIcon}, Đáp án: ${correctIcon}) ${icon}</span>
                        </li>
                    `;
                });
            }

            html += `</ul></div>`;
        });

        quizReviewContainer.innerHTML = html;
    }

    // --- Redemption Mode ---
    if (redemptionQuizBtn) {
        redemptionQuizBtn.addEventListener('click', () => {
            const incorrectQs = quizReviewData.filter(r => !r.isCorrect).map(r => r.question);
            if (incorrectQs.length > 0) {
                isRedemptionMode = true;
                studentQuiz.questions = JSON.parse(JSON.stringify(incorrectQs));
                currentQuestionIndex = 0;
                
                quizResultsArea.classList.add('hidden');
                quizPlayArea.classList.remove('hidden');
                document.body.classList.add('quiz-active');
                
                if (quizTitle) quizTitle.textContent = "Vòng gỡ điểm";
                renderStudentQuestion();
            }
        });
    }

    if (restartQuizBtn) {
        restartQuizBtn.addEventListener('click', startQuiz);
    }

    if (loadAnotherQuizBtn) {
        loadAnotherQuizBtn.addEventListener('click', () => {
            quizResultsArea.classList.add('hidden');
            quizUploadArea.classList.remove('hidden');
            document.body.classList.remove('quiz-active');
        });
    }

    // --- Confetti Animation ---
    function createConfetti() {
        const colors = ['#5571ed', '#6366f2', '#10b981', '#fbbf24', 'palevioletred', 'crimson'];
        const count = 80;
        
        for (let i = 0; i < count; i++) {
            setTimeout(() => {
                const conf = document.createElement('div');
                conf.className = 'confetti';
                conf.style.left = `${Math.random() * 100}vw`;
                conf.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
                conf.style.animationDelay = `${Math.random() * 0.4}s`;
                conf.style.animationDuration = `${Math.random() * 1.5 + 2.5}s`;
                document.body.appendChild(conf);

                // Autoremove after falling
                setTimeout(() => conf.remove(), 4000);
            }, i * 35);
        }
    }
});
