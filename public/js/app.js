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
        document.getElementById('pain-modal').classList.add('hidden');
    },

    submitPatientAnalysis: async (e) => {
        e.preventDefault();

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

        container.innerHTML += createCard('Possible Causes', parsed.possibleCauses);
        container.innerHTML += createCard('Risk Level', parsed.riskLevel, riskClass);
        container.innerHTML += createCard('When to See Doctor', parsed.whenToSeeDoctor);
        container.innerHTML += createCard('Home Care Advice', parsed.homeCareAdvice);
        container.innerHTML += createCard('Urgency (1-10)', parsed.urgencyLevel);

        // Append close btn
        container.innerHTML += `<div class="modal-actions" style="justify-content:center"><button class="cyber-btn" onclick="app.closePainModal()">Close Analysis</button></div>`;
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
        document.getElementById('doctor-modal').classList.add('hidden');
    },

    submitDoctorAnalysis: async (e) => {
        e.preventDefault();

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
            const jsonStr = resultString.match(/\{[\s\S]*\}/)[0];
            parsed = JSON.parse(jsonStr);
        } catch (e) {
            console.log("Failed to parse JSON directly, showing raw format");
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

        container.innerHTML += `<div class="modal-actions" style="justify-content:center"><button class="cyber-btn" onclick="app.closeDoctorModal()">Close Analysis</button></div>`;
    }
};

window.onload = () => {
    // Show role selection by default
    app.showView('role-selection');
};
