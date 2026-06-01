const travelForm = document.getElementById('travelForm');
const generateButton = document.getElementById('generateButton');
const formMessage = document.getElementById('formMessage');
const resultOutput = document.getElementById('resultOutput');
const sourceStatus = document.getElementById('sourceStatus');
const chatSection = document.getElementById('chatSection');
const chatForm = document.getElementById('chatForm');
const chatButton = document.getElementById('chatButton');
const chatMessages = document.getElementById('chatMessages');
const startDateInput = travelForm.elements.startDate;

let latestPlan = '';
let latestUserInput = null;
let latestContext = null;

function getTodayString() {
  const now = new Date();
  const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return localDate.toISOString().split('T')[0];
}

function setMinimumStartDate() {
  const today = getTodayString();
  startDateInput.min = today;

  if (!startDateInput.value || startDateInput.value < today) {
    startDateInput.value = today;
  }
}

function setLoading(isLoading) {
  generateButton.disabled = isLoading;
  generateButton.classList.toggle('is-loading', isLoading);
  generateButton.querySelector('.button-text').textContent = isLoading
    ? 'Memproses data...'
    : 'Generate Travel Planner';
}

function formatCurrency(value) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(Number(value || 0));
}

function getFormPayload(form) {
  const formData = new FormData(form);
  const selectedInterest = formData.get('interests');

  return {
    destination: formData.get('destination').trim(),
    startDate: formData.get('startDate'),
    duration: Number(formData.get('duration')),
    budget: Number(formData.get('budget')),
    people: Number(formData.get('people')),
    interests: selectedInterest ? [selectedInterest] : [],
    travelStyle: formData.get('travelStyle'),
    transportation: formData.get('transportation')
  };
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function renderInlineMarkdown(value) {
  return escapeHtml(value)
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>');
}

function renderMarkdown(markdown) {
  const lines = String(markdown || '').split(/\r?\n/);
  const html = [];
  let listType = null;

  function closeList() {
    if (listType) {
      html.push(`</${listType}>`);
      listType = null;
    }
  }

  lines.forEach((line) => {
    const trimmed = line.trim();

    if (!trimmed) {
      closeList();
      return;
    }

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      closeList();
      const level = Math.min(Number(headingMatch[1].length) + 1, 4);
      html.push(`<h${level}>${renderInlineMarkdown(headingMatch[2])}</h${level}>`);
      return;
    }

    const numberedMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (numberedMatch) {
      if (listType !== 'ol') {
        closeList();
        listType = 'ol';
        html.push('<ol>');
      }
      html.push(`<li>${renderInlineMarkdown(numberedMatch[2])}</li>`);
      return;
    }

    const bulletMatch = trimmed.match(/^[-*]\s+(.*)$/);
    if (bulletMatch) {
      if (listType !== 'ul') {
        closeList();
        listType = 'ul';
        html.push('<ul>');
      }
      html.push(`<li>${renderInlineMarkdown(bulletMatch[1])}</li>`);
      return;
    }

    closeList();
    html.push(`<p>${renderInlineMarkdown(trimmed)}</p>`);
  });

  closeList();
  return html.join('');
}

function renderSourceStatus(sources) {
  const items = [
    ['OpenTripMap', sources.openTripMap],
    ['OpenWeather', sources.openWeather],
    ['Kaggle + SQLite', sources.kaggleSQLite],
    ['Hotel + SQLite', sources.hotelSQLite]
  ];

  sourceStatus.innerHTML = items
    .map(([label, source]) => {
      let countText = `${source.totalForecastItems || 0} data cuaca`;

      if (source.totalPlaces !== undefined) {
        countText = `${source.totalPlaces} data tempat`;
      }

      if (source.totalHotels !== undefined) {
        countText = `${source.totalHotels} hotel, ${source.totalPriceSummaries || 0} ringkasan harga`;
      }

      return `
        <div class="status-item ${source.ok ? 'status-ok' : 'status-warning'}">
          <strong>${label}</strong>
          <p>${source.message}</p>
          <p>${countText}</p>
        </div>
      `;
    })
    .join('');

  sourceStatus.hidden = false;
}

function addChatMessage(role, text) {
  const message = document.createElement('div');
  message.className = `message ${role}`;
  if (role === 'ai') {
    message.innerHTML = renderMarkdown(text);
  } else {
    message.textContent = text;
  }
  chatMessages.appendChild(message);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

travelForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  formMessage.textContent = '';

  if (startDateInput.value < getTodayString()) {
    formMessage.textContent = 'Tanggal mulai tidak boleh di masa lampau.';
    startDateInput.focus();
    return;
  }

  setLoading(true);
  resultOutput.classList.remove('empty');
  resultOutput.textContent = 'Mengambil data destinasi, cuaca, dataset, lalu meminta Gemini membuat itinerary...';
  chatSection.hidden = true;
  chatMessages.innerHTML = '';
  sourceStatus.hidden = true;

  const payload = getFormPayload(travelForm);

  try {
    const response = await fetch('/generate-travel-plan', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || 'Gagal membuat travel planner.');
    }

    latestPlan = data.plan;
    latestUserInput = data.context.userInput;
    latestContext = data.context;

    resultOutput.innerHTML = renderMarkdown(data.plan);
    renderSourceStatus(data.sources);
    chatSection.hidden = false;
    addChatMessage(
      'ai',
      `Itinerary untuk ${payload.destination} sudah dibuat dengan budget ${formatCurrency(payload.budget)}. Silakan tanya lanjutan jika ingin diubah.`
    );
  } catch (error) {
    resultOutput.classList.add('empty');
    resultOutput.textContent = 'Belum ada itinerary yang berhasil dibuat.';
    formMessage.textContent = error.message;
  } finally {
    setLoading(false);
  }
});

setMinimumStartDate();

chatForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const questionInput = chatForm.elements.question;
  const question = questionInput.value.trim();

  if (!question || !latestPlan) {
    return;
  }

  addChatMessage('user', question);
  questionInput.value = '';
  chatButton.disabled = true;
  chatButton.textContent = '...';

  try {
    const response = await fetch('/chat-travel', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        question,
        previousPlan: latestPlan,
        userInput: latestUserInput,
        contextData: latestContext
      })
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || 'Gagal memproses chat.');
    }

    addChatMessage('ai', data.answer);
  } catch (error) {
    addChatMessage('ai', `Maaf, chat gagal diproses: ${error.message}`);
  } finally {
    chatButton.disabled = false;
    chatButton.textContent = 'Kirim';
  }
});
