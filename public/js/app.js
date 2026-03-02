const VoiceAssistant = {
    synth: window.speechSynthesis,
    status: 'stopped', // 'stopped', 'playing', 'paused'
    utterancesToQueue: [],
    selectedVoice: null,

    init(containerId) {
        this.stop();

        // Preload voices
        if (this.synth.getVoices().length === 0) {
            this.synth.onvoiceschanged = () => {
                this.synth.getVoices();
            };
        }

        const container = document.getElementById(containerId);
        if (!container) return;

        const cards = Array.from(container.querySelectorAll('.result-card'));

        let emergencyCard = null;
        let otherCards = [];

        cards.forEach(card => {
            const titleEl = card.querySelector('h4');
            if (titleEl && titleEl.innerText.toLowerCase().includes('emergency warning signs')) {
                emergencyCard = card;
            } else {
                otherCards.push(card);
            }
        });

        // Ensure Emergency Warning Signs is at the end
        const sortedCards = emergencyCard ? [...otherCards, emergencyCard] : otherCards;

        this.utterancesToQueue = [];

        sortedCards.forEach(card => {
            const titleEl = card.querySelector('h4');
            if (titleEl) {
                const isEmergency = titleEl.innerText.toLowerCase().includes('emergency warning signs');

                this.utterancesToQueue.push({
                    text: titleEl.innerText,
                    rate: isEmergency ? 0.85 : 1,
                    pitch: isEmergency ? 1.1 : 1
                });

                // Get all paragraphs and list items in logical order
                const contentNodes = card.querySelectorAll('p, li');
                contentNodes.forEach(node => {
                    if (node.innerText.trim()) {
                        this.utterancesToQueue.push({
                            text: node.innerText.trim(),
                            rate: isEmergency ? 0.85 : 1,
                            pitch: isEmergency ? 1.0 : 1
                        });
                    }
                });
            } else {
                // For raw output where there are no h4s, just read paragraphs
                const pNodes = card.querySelectorAll('p');
                pNodes.forEach(p => {
                    if (p.innerText.trim()) {
                        this.utterancesToQueue.push({
                            text: p.innerText.trim(),
                            rate: 1, pitch: 1
                        });
                    }
                });
            }
        });
    },

    toggle() {
        const btn = document.getElementById('voice-assistant-btn');
        if (this.status === 'stopped') {
            if (this.utterancesToQueue && this.utterancesToQueue.length > 0) {
                this.status = 'playing';
                if (btn) btn.innerHTML = '<span style="margin-right:8px;">⏸</span> Pause Audio';

                if (!this.selectedVoice) {
                    const voices = this.synth.getVoices();
                    // Prioritize clear and natural English voices
                    this.selectedVoice = voices.find(v => v.name.includes('Google US English') || v.name.includes('Google UK English Female'))
                        || voices.find(v => v.name.toLowerCase().includes('natural') && v.lang.includes('en'))
                        || voices.find(v => v.name.includes('Microsoft Hazel') || v.name.includes('Microsoft Zira') || v.name.includes('Microsoft Mark'))
                        || voices.find(v => v.lang.startsWith('en'));
                }

                this.utterancesToQueue.forEach((item, index) => {
                    const u = new SpeechSynthesisUtterance(item.text);
                    if (this.selectedVoice) u.voice = this.selectedVoice;
                    // Lower rate slightly for clearer medical reading
                    u.rate = item.rate * 0.92;
                    u.pitch = item.pitch;

                    if (index === this.utterancesToQueue.length - 1) {
                        u.onend = () => this.resetState();
                    }
                    this.synth.speak(u);
                });
            }
        } else if (this.status === 'playing') {
            this.status = 'paused';
            this.synth.pause();
            if (btn) btn.innerHTML = '<span style="margin-right:8px;">▶</span> Resume Audio';
        } else if (this.status === 'paused') {
            this.status = 'playing';
            this.synth.resume();
            if (btn) btn.innerHTML = '<span style="margin-right:8px;">⏸</span> Pause Audio';
        }
    },

    stop() {
        this.synth.cancel();
        this.resetState();
    },

    resetState() {
        this.status = 'stopped';
        const btn = document.getElementById('voice-assistant-btn');
        if (btn) btn.innerHTML = '<span style="margin-right:8px;">🔊</span> Read Analysis';
    }
};

const app = {
    state: {
        patient: {},
        doctor: {},
        currentPart: ''
    },

    showView: (viewId) => {
        document.querySelectorAll('.view').forEach(v => {
            v.classList.remove('active');
            v.classList.add('hidden');
        });

        const targetView = document.getElementById(viewId);
        targetView.classList.remove('hidden');

        // Wait for next frame to apply active class for transition
        requestAnimationFrame(() => {
            targetView.classList.add('active');
        });

        // Initialize 3D contexts if necessary
        if (viewId === 'patient-anatomy') {
            initPatient3D();
        } else if (viewId === 'doctor-anatomy') {
            initDoctor3D();
        } else {
            // Clean up or pause render loops
            if (window.patientRenderer) window.patientControls.enabled = false;
            if (window.doctorRenderer) window.doctorControls.enabled = false;
        }

        // Stop Voice Assistant if navigating away
        VoiceAssistant.stop();
    },

    handlePatientLogin: (e) => {
        e.preventDefault();
        app.state.patient = {
            name: document.getElementById('patient-name').value,
            gender: document.getElementById('patient-gender').value,
            age: document.getElementById('patient-age').value,
            bp: document.getElementById('patient-bp').value,
            sugar: document.getElementById('patient-sugar').value,
            hr: document.getElementById('patient-hr').value
        };

        // Update UI
        document.getElementById('display-p-name').innerText = app.state.patient.name;
        document.getElementById('display-p-age').innerText = `${app.state.patient.age} yrs`;
        document.getElementById('display-p-gender').innerText = app.state.patient.gender;

        const hrBadge = document.getElementById('display-p-hr');
        if (app.state.patient.hr && app.state.patient.hr.trim() !== '') {
            hrBadge.innerText = `HR: ${app.state.patient.hr} bpm`;
            const hrVal = parseInt(app.state.patient.hr, 10);
            if (!isNaN(hrVal)) {
                if (hrVal < 60 || hrVal > 100) hrBadge.style.color = 'var(--warning)';
                else hrBadge.style.color = 'var(--success)';
            } else {
                hrBadge.style.removeProperty('color');
            }
        } else {
            hrBadge.innerText = `HR: --`;
            hrBadge.style.removeProperty('color');
        }

        const bpBadge = document.getElementById('display-p-bp');
        if (app.state.patient.bp && app.state.patient.bp.trim() !== '') {
            bpBadge.innerText = `BP: ${app.state.patient.bp}`;
            const bpParts = app.state.patient.bp.split('/');
            if (bpParts.length === 2) {
                const sys = parseInt(bpParts[0], 10);
                const dia = parseInt(bpParts[1], 10);
                if (!isNaN(sys) && !isNaN(dia)) {
                    if (sys < 90 || dia < 60) bpBadge.style.color = 'var(--warning)';
                    else if (sys > 120 || dia > 80) bpBadge.style.color = 'var(--danger)';
                    else bpBadge.style.color = 'var(--success)';
                } else {
                    bpBadge.style.removeProperty('color');
                }
            } else {
                bpBadge.style.removeProperty('color');
            }
        } else {
            bpBadge.innerText = `BP: --`;
            bpBadge.style.removeProperty('color');
        }

        const sugarBadge = document.getElementById('display-p-sugar');
        if (app.state.patient.sugar && app.state.patient.sugar.trim() !== '') {
            sugarBadge.innerText = `Sugar: ${app.state.patient.sugar}`;
            const sugarVal = parseInt(app.state.patient.sugar, 10);
            if (!isNaN(sugarVal)) {
                if (sugarVal < 70) sugarBadge.style.color = 'var(--warning)';
                else if (sugarVal > 140) sugarBadge.style.color = 'var(--danger)';
                else sugarBadge.style.color = 'var(--success)';
            } else {
                sugarBadge.style.removeProperty('color');
            }
        } else {
            sugarBadge.innerText = `Sugar: --`;
            sugarBadge.style.removeProperty('color');
        }

        app.showView('patient-anatomy');
        app.fetchHealthSuggestions();
    },

    handleDoctorLogin: (e) => {
        e.preventDefault();
        const email = document.getElementById('doctor-email').value;
        const pass = document.getElementById('doctor-password').value;

        if (email !== 'aidoctor@gmail.com' || pass !== '123456789') {
            document.getElementById('doctor-error').innerText = 'Access Denied: Invalid Credentials';
            return;
        }

        app.state.doctor = {
            name: document.getElementById('doctor-name').value,
            theme: document.getElementById('doctor-theme').value
        };

        document.getElementById('display-d-name').innerText = app.state.doctor.name;
        document.getElementById('display-d-theme').innerText = app.state.doctor.theme;

        if (app.state.doctor.theme === 'Nervous System') {
            document.getElementById('ns-left-panel').classList.remove('hidden');
        } else {
            document.getElementById('ns-left-panel').classList.add('hidden');
        }

        app.showView('doctor-anatomy');
    },

    fetchHealthSuggestions: async () => {
        const panel = document.getElementById('health-suggestions-panel');
        const list = document.getElementById('health-suggestions-list');
        const loading = document.getElementById('health-loading');

        panel.classList.remove('hidden');
        list.innerHTML = '';
        loading.classList.remove('hidden');

        try {
            const res = await fetch('http://localhost:3000/api/health-suggestions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(app.state.patient)
            });

            if (!res.ok) {
                throw new Error(`Server returned ${res.status}: Ensure you have restarted the Node.js server!`);
            }

            const data = await res.json();

            loading.classList.add('hidden');
            let suggestions = [];
            try {
                // Ensure robustness against LLM variations in formatting
                const jsonMatch = data.result.match(/\[[\s\S]*\]/);
                if (jsonMatch) {
                    suggestions = JSON.parse(jsonMatch[0]);
                } else {
                    throw new Error("No JSON format found in response");
                }
            } catch (e) {
                console.warn("Falling back to line-by-line parse due to invalid JSON format from AI.", e);
                suggestions = data.result.split('\n').filter(s => s.trim().length > 5);
            }

            // Render up to 5 items to UI
            suggestions.slice(0, 5).forEach((text, index) => {
                const li = document.createElement('li');
                // Strip numbers/bullets from beginning if AI included them incorrectly
                li.innerText = text.replace(/^[-\d.*]+\s*/, '').trim();
                li.style.animationDelay = `${index * 0.15}s`;
                list.appendChild(li);
            });

        } catch (err) {
            console.error('Failed to load health suggestions:', err);
            loading.classList.add('hidden');
            list.innerHTML = '<li style="color: var(--danger)">Unable to load insights at this time. Please try logging in again later.</li>';
        }
    },

    openPainModal: (partName) => {
        app.state.currentPart = partName;
        document.getElementById('pain-part-name').innerText = partName.toUpperCase();
        document.getElementById('pain-part-id').value = partName;
        document.getElementById('patient-results').classList.add('hidden');
        document.getElementById('patient-results').innerHTML = '';
        document.getElementById('pain-form').style.display = 'block';
        document.getElementById('pain-modal').classList.remove('hidden');
    },

    closePainModal: () => {
        VoiceAssistant.stop();
        document.getElementById('pain-modal').classList.add('hidden');
    },

    submitPatientAnalysis: async (e) => {
        e.preventDefault();
        VoiceAssistant.stop();

        const payload = {
            ...app.state.patient,
            bodyPart: app.state.currentPart,
            intensity: document.getElementById('pain-intensity').value,
            duration: document.getElementById('pain-duration').value,
            activity: document.getElementById('pain-activity').value,
            swelling: document.getElementById('pain-swelling').value,
            injury: document.getElementById('pain-injury').value,
            symptoms: document.getElementById('pain-symptoms').value
        };

        document.getElementById('pain-form').style.display = 'none';
        document.getElementById('patient-loading').classList.remove('hidden');

        try {
            const res = await fetch('http://localhost:3000/api/analyze-patient', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();

            document.getElementById('patient-loading').classList.add('hidden');
            app.renderPatientResults(data.result);
        } catch (err) {
            console.error(err);
            document.getElementById('patient-loading').classList.add('hidden');
            document.getElementById('pain-form').style.display = 'block';
            alert('Analysis failed. Check console.');
        }
    },

    renderPatientResults: (resultString) => {
        // Simple regex parser for markdown JSON blocks, or fallback parsing
        let parsed = {};
        try {
            const jsonStr = resultString.match(/\{[\s\S]*\}/)[0];
            parsed = JSON.parse(jsonStr);
        } catch (e) {
            console.log("Failed to parse JSON directly, showing raw format");
            parsed = { raw: resultString };
        }

        const container = document.getElementById('patient-results');
        document.getElementById('patient-loading').classList.add('hidden'); // Guarantee loading is hidden
        container.classList.remove('hidden');
        container.innerHTML = '';

        if (parsed.raw) {
            container.innerHTML = `<div class="result-card"><p>${parsed.raw.replace(/\n/g, '<br>')}</p></div>`;
            return;
        }

        const createCard = (title, content, extraClass = '') => {
            let inner = '';
            if (Array.isArray(content)) {
                inner = `<ul>${content.map(c => `<li>${c}</li>`).join('')}</ul>`;
            } else {
                inner = `<p>${content}</p>`;
            }
            return `<div class="result-card ${extraClass}"><h4>${title}</h4>${inner}</div>`;
        };

        const riskClass = `risk-${parsed.riskLevel ? parsed.riskLevel.trim() : 'Low'}`;

        container.innerHTML += createCard('Types of Pain', parsed.typesOfPain);
        container.innerHTML += createCard('Possible Diseases', parsed.possibleDiseases);
        container.innerHTML += createCard('Causes of Problem', parsed.causesOfProblem);
        container.innerHTML += createCard('Risk Level', parsed.riskLevel, riskClass);
        // Add gender-specific or generic styling class if needed, but simple card covers it
        container.innerHTML += createCard('Home Remedies', parsed.homeRemedies);
        container.innerHTML += createCard('Food Deficiency Guidance', parsed.foodDeficiencyGuidance);
        container.innerHTML += createCard('Medicines Guidance', parsed.medicinesGuidance);
        container.innerHTML += createCard('Doctor Consultation', parsed.doctorConsultation);
        container.innerHTML += createCard('Prevention Tips', parsed.preventionTips);
        container.innerHTML += createCard('Emergency Warning Signs', parsed.emergencyWarningSigns, 'border-red');

        // Append close btn and voice assistant btn
        container.innerHTML += `
            <div class="modal-actions" style="justify-content:center; gap: 10px; margin-top: 20px;">
                <button id="voice-assistant-btn" class="cyber-btn" onclick="VoiceAssistant.toggle()" style="background: rgba(0, 150, 255, 0.2); border-color: #0096ff;">
                    <span style="margin-right:8px;">🔊</span> Read Analysis
                </button>
                <button class="cyber-btn" onclick="app.closePainModal()">Close Analysis</button>
            </div>
        `;

        // Initialize voice assistant with the new content
        VoiceAssistant.init('patient-results');
    },

    openDoctorModal: (partName) => {
        app.state.currentPart = partName;
        document.getElementById('doc-part-name').innerText = partName.toUpperCase();
        document.getElementById('doc-part-id').value = partName;
        document.getElementById('doctor-results').classList.add('hidden');
        document.getElementById('doctor-results').innerHTML = '';
        document.getElementById('doc-form').style.display = 'block';
        document.getElementById('doctor-modal').classList.remove('hidden');
    },

    closeDoctorModal: () => {
        VoiceAssistant.stop();
        document.getElementById('doctor-modal').classList.add('hidden');

        // Reset the Neural Signal Monitor
        const neuralNodes = document.querySelectorAll('.neural-node');
        if (neuralNodes.length > 0) {
            neuralNodes.forEach(node => node.classList.remove('active'));
            const impulses = document.querySelectorAll('.neural-impulse');
            impulses.forEach(imp => imp.style.animationDuration = '2s');

            const nsSpeed = document.getElementById('ns-speed');
            if (nsSpeed) nsSpeed.innerText = '110 m/s';

            const nsStatus = document.getElementById('ns-status');
            if (nsStatus) {
                nsStatus.innerText = 'ACTIVE';
                nsStatus.style.color = 'var(--success)';
            }

            const nsResponse = document.getElementById('ns-response');
            if (nsResponse) nsResponse.innerText = '0.12 s';
        }
    },

    submitDoctorAnalysis: async (e) => {
        e.preventDefault();
        VoiceAssistant.stop();

        const payload = {
            theme: app.state.doctor.theme,
            partName: app.state.currentPart,
            description: document.getElementById('doc-description').value
        };

        document.getElementById('doc-form').style.display = 'none';
        document.getElementById('doctor-loading').classList.remove('hidden');

        try {
            const res = await fetch('http://localhost:3000/api/analyze-doctor', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();

            document.getElementById('doctor-loading').classList.add('hidden');
            app.renderDoctorResults(data.result);
        } catch (err) {
            console.error(err);
            document.getElementById('doctor-loading').classList.add('hidden');
            document.getElementById('doc-form').style.display = 'block';
            alert('Analysis failed. Check console.');
        }
    },

    renderDoctorResults: (resultString) => {
        let parsed = {};
        try {
            // Remove markdown code block wrapping if present
            let cleanString = resultString.trim();
            if (cleanString.startsWith('```json')) {
                cleanString = cleanString.substring(7);
            } else if (cleanString.startsWith('```')) {
                cleanString = cleanString.substring(3);
            }
            if (cleanString.endsWith('```')) {
                cleanString = cleanString.substring(0, cleanString.length - 3);
            }

            // Try direct parse first
            try {
                parsed = JSON.parse(cleanString);
            } catch (e1) {
                // Regex fallback for loose JSON block
                const jsonMatch = cleanString.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    parsed = JSON.parse(jsonMatch[0]);
                } else {
                    throw e1;
                }
            }
        } catch (e) {
            console.log("Failed to parse JSON directly, showing raw format", e);
            parsed = { raw: resultString };
        }

        const container = document.getElementById('doctor-results');
        container.classList.remove('hidden');
        container.innerHTML = '';

        if (parsed.raw) {
            container.innerHTML = `<div class="result-card"><p>${parsed.raw.replace(/\n/g, '<br>')}</p></div>`;
            return;
        }

        const createCard = (title, content) => {
            if (!content) return ''; // Skip empty cards
            let inner = '';
            if (Array.isArray(content)) {
                inner = `<ul>${content.map(c => `<li>${c}</li>`).join('')}</ul>`;
            } else {
                inner = `<p>${content}</p>`;
            }
            return `<div class="result-card"><h4>${title}</h4>${inner}</div>`;
        };

        container.innerHTML += createCard('Anatomy Description', parsed.anatomyDescription);
        container.innerHTML += createCard('Function', parsed.function);
        container.innerHTML += createCard('Common Disorders', parsed.commonDisorders);
        container.innerHTML += createCard('Symptoms', parsed.symptoms);
        container.innerHTML += createCard('Clinical Relevance', parsed.clinicalRelevance);
        container.innerHTML += createCard('Diagnostic Methods', parsed.diagnosticMethods);

        // Append close btn and voice assistant btn
        container.innerHTML += `
            <div class="modal-actions" style="justify-content:center; gap: 10px; margin-top: 20px;">
                <button id="voice-assistant-btn" class="cyber-btn" onclick="VoiceAssistant.toggle()" style="background: rgba(0, 150, 255, 0.2); border-color: #0096ff;">
                    <span style="margin-right:8px;">🔊</span> Read Analysis
                </button>
                <button class="cyber-btn" onclick="app.closeDoctorModal()">Close Analysis</button>
            </div>
        `;

        // Initialize voice assistant with the new content
        VoiceAssistant.init('doctor-results');
    }
};

window.onload = () => {
    // Show role selection by default
    app.showView('role-selection');
};
