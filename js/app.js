/**
 * ==========================================================================
 * TASKFLOW - APLICAÇÃO DE GERENCIAMENTO DE TAREFAS
 * ==========================================================================
 * Arquitetura e Boas Práticas:
 * - Padrão de Estado Centralizado (Single Source of Truth)
 * - Persistência Segura com LocalStorage e Fallbacks
 * - Renderização Reativa e Eficiente da Interface
 * - Sanitização de Entradas para Prevenção de XSS
 * - Acessibilidade e Suporte Completo a Atalhos de Teclado
 * ==========================================================================
 */

'use strict';

// ==========================================================================
// 1. CONFIGURAÇÕES & ESTADO INICIAL
// ==========================================================================

/**
 * Chaves de armazenamento no LocalStorage do navegador.
 */
const STORAGE_KEYS = {
    TASKS: 'taskflow_tasks_data',
    THEME: 'taskflow_theme_preference'
};

/**
 * Dados de exemplo para inicialização do usuário (apenas na primeira visita).
 */
const INITIAL_DEMO_TASKS = [
    {
        id: 'task-1',
        title: 'Explorar as funcionalidades do TaskFlow 🚀',
        category: 'Projetos',
        priority: 'alta',
        dueDate: new Date().toISOString().split('T')[0],
        completed: false,
        createdAt: Date.now() - 3600000 * 3
    },
    {
        id: 'task-2',
        title: 'Revisar código e boas práticas de desenvolvimento',
        category: 'Trabalho',
        priority: 'media',
        dueDate: '',
        completed: true,
        createdAt: Date.now() - 3600000 * 2
    },
    {
        id: 'task-3',
        title: 'Beber água e fazer uma pausa de 10 minutos',
        category: 'Saúde',
        priority: 'baixa',
        dueDate: '',
        completed: false,
        createdAt: Date.now() - 3600000
    }
];

/**
 * Estado Central da Aplicação.
 */
const AppState = {
    tasks: [],
    filter: 'all',          // 'all' | 'pending' | 'completed'
    searchQuery: '',        // Filtro textual
    sortBy: 'created-desc',  // 'created-desc' | 'created-asc' | 'priority-desc' | 'due-date'
    theme: 'light'          // 'light' | 'dark'
};

// ==========================================================================
// 2. REFERÊNCIAS DO DOM (Elementos da Interface)
// ==========================================================================

const DOM = {
    // Cabeçalho & Tema
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    currentDateElem: document.getElementById('current-date'),
    dynamicGreetingElem: document.getElementById('dynamic-greeting'),

    // Visão Geral & Estatísticas
    progressPercent: document.getElementById('progress-percent'),
    progressBarFill: document.getElementById('progress-bar-fill'),
    statTotal: document.getElementById('stat-total'),
    statPending: document.getElementById('stat-pending'),
    statCompleted: document.getElementById('stat-completed'),

    // Formulário de Nova Tarefa
    taskForm: document.getElementById('task-form'),
    inputTitle: document.getElementById('task-input-title'),
    inputCategory: document.getElementById('task-input-category'),
    inputPriority: document.getElementById('task-input-priority'),
    inputDate: document.getElementById('task-input-date'),

    // Filtros e Ferramentas
    filterTabs: document.querySelectorAll('.tab-btn'),
    countAll: document.getElementById('count-all'),
    countPending: document.getElementById('count-pending'),
    countCompleted: document.getElementById('count-completed'),
    searchInput: document.getElementById('search-input'),
    clearSearchBtn: document.getElementById('clear-search-btn'),
    sortSelect: document.getElementById('sort-select'),
    btnClearCompleted: document.getElementById('btn-clear-completed'),

    // Lista de Tarefas & Estado Vazio
    taskList: document.getElementById('task-list'),
    emptyState: document.getElementById('empty-state'),
    emptyTitle: document.getElementById('empty-title'),
    emptySubtitle: document.getElementById('empty-subtitle'),

    // Modal de Edição
    editModal: document.getElementById('edit-modal'),
    editForm: document.getElementById('edit-task-form'),
    editId: document.getElementById('edit-task-id'),
    editTitle: document.getElementById('edit-task-title'),
    editCategory: document.getElementById('edit-task-category'),
    editPriority: document.getElementById('edit-task-priority'),
    editDate: document.getElementById('edit-task-date'),
    btnCloseModal: document.getElementById('btn-close-modal'),
    btnCancelEdit: document.getElementById('btn-cancel-edit'),

    // Container de Toasts
    toastContainer: document.getElementById('toast-container')
};

// ==========================================================================
// 3. CONTROLADOR DE PERSISTÊNCIA (LocalStorage)
// ==========================================================================

const StorageController = {
    /**
     * Carrega as tarefas salvas no LocalStorage ou retorna as de demonstração.
     * @returns {Array<Object>} Lista de tarefas.
     */
    loadTasks() {
        try {
            const rawData = localStorage.getItem(STORAGE_KEYS.TASKS);
            if (!rawData) {
                this.saveTasks(INITIAL_DEMO_TASKS);
                return INITIAL_DEMO_TASKS;
            }
            return JSON.parse(rawData);
        } catch (error) {
            console.error('Erro ao ler tarefas do LocalStorage:', error);
            return INITIAL_DEMO_TASKS;
        }
    },

    /**
     * Salva a lista de tarefas no LocalStorage.
     * @param {Array<Object>} tasks - Lista de tarefas a persistir.
     */
    saveTasks(tasks) {
        try {
            localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
        } catch (error) {
            console.error('Erro ao salvar tarefas no LocalStorage:', error);
            showToast('Erro ao salvar os dados no navegador.', 'warning');
        }
    },

    /**
     * Carrega a preferência de tema do usuário.
     * @returns {string} 'light' ou 'dark'.
     */
    loadTheme() {
        const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME);
        if (savedTheme) return savedTheme;

        // Caso não haja preferência salva, verifica o tema do sistema operacional
        if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
            return 'dark';
        }
        return 'light';
    },

    /**
     * Salva a preferência de tema no LocalStorage.
     * @param {string} theme - 'light' ou 'dark'.
     */
    saveTheme(theme) {
        localStorage.setItem(STORAGE_KEYS.THEME, theme);
    }
};

// ==========================================================================
// 4. MÉTODOS DE MANIPULAÇÃO DE DADOS (CRUD)
// ==========================================================================

/**
 * Cria e adiciona uma nova tarefa ao estado.
 * @param {string} title - Título descritivo da tarefa.
 * @param {string} category - Categoria associada.
 * @param {string} priority - Nível de prioridade ('baixa' | 'media' | 'alta').
 * @param {string} dueDate - Data no formato YYYY-MM-DD (opcional).
 */
function addTask(title, category, priority, dueDate) {
    const newTask = {
        id: 'task-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
        title: title.trim(),
        category: category || 'Pessoal',
        priority: priority || 'media',
        dueDate: dueDate || '',
        completed: false,
        createdAt: Date.now()
    };

    AppState.tasks.unshift(newTask);
    StorageController.saveTasks(AppState.tasks);
    renderApp();
    showToast('Tarefa adicionada com sucesso! ✨');
}

/**
 * Alterna o status de conclusão de uma tarefa.
 * @param {string} id - Identificador único da tarefa.
 */
function toggleTaskCompletion(id) {
    const task = AppState.tasks.find(t => t.id === id);
    if (!task) return;

    task.completed = !task.completed;
    StorageController.saveTasks(AppState.tasks);
    renderApp();

    if (task.completed) {
        showToast('Tarefa marcada como concluída! 🎉');
    }
}

/**
 * Atualiza os dados de uma tarefa existente.
 * @param {string} id - Identificador único da tarefa.
 * @param {Object} updatedFields - Campos atualizados.
 */
function updateTask(id, updatedFields) {
    const taskIndex = AppState.tasks.findIndex(t => t.id === id);
    if (taskIndex === -1) return;

    AppState.tasks[taskIndex] = {
        ...AppState.tasks[taskIndex],
        ...updatedFields
    };

    StorageController.saveTasks(AppState.tasks);
    renderApp();
    showToast('Tarefa atualizada com sucesso!');
}

/**
 * Remove uma tarefa individual do estado.
 * @param {string} id - Identificador único da tarefa.
 */
function deleteTask(id) {
    AppState.tasks = AppState.tasks.filter(t => t.id !== id);
    StorageController.saveTasks(AppState.tasks);
    renderApp();
    showToast('Tarefa removida com sucesso.', 'info');
}

/**
 * Remove todas as tarefas marcadas como concluídas.
 */
function clearCompletedTasks() {
    const completedCount = AppState.tasks.filter(t => t.completed).length;
    if (completedCount === 0) {
        showToast('Nenhuma tarefa concluída para limpar.', 'info');
        return;
    }

    if (confirm(`Deseja realmente remover ${completedCount} tarefa(s) concluída(s)?`)) {
        AppState.tasks = AppState.tasks.filter(t => !t.completed);
        StorageController.saveTasks(AppState.tasks);
        renderApp();
        showToast(`${completedCount} tarefa(s) concluída(s) foram removidas!`);
    }
}

// ==========================================================================
// 5. PROCESSAMENTO DE FILTROS & ORDENAÇÃO
// ==========================================================================

/**
 * Retorna a lista de tarefas filtrada e ordenada com base no estado atual.
 * @returns {Array<Object>} Lista processada para exibição.
 */
function getFilteredAndSortedTasks() {
    // 1. Filtragem por Status (Tab)
    let list = AppState.tasks.filter(task => {
        if (AppState.filter === 'pending') return !task.completed;
        if (AppState.filter === 'completed') return task.completed;
        return true; // 'all'
    });

    // 2. Filtragem por Termo de Busca
    if (AppState.searchQuery.trim() !== '') {
        const query = AppState.searchQuery.toLowerCase().trim();
        list = list.filter(task => 
            task.title.toLowerCase().includes(query) || 
            task.category.toLowerCase().includes(query)
        );
    }

    // 3. Ordenação dos Resultados
    const priorityWeights = { alta: 3, media: 2, baixa: 1 };

    list.sort((a, b) => {
        switch (AppState.sortBy) {
            case 'created-asc':
                return a.createdAt - b.createdAt;
            case 'priority-desc':
                return (priorityWeights[b.priority] || 0) - (priorityWeights[a.priority] || 0);
            case 'due-date':
                if (!a.dueDate) return 1;
                if (!b.dueDate) return -1;
                return new Date(a.dueDate) - new Date(b.dueDate);
            case 'created-desc':
            default:
                return b.createdAt - a.createdAt;
        }
    });

    return list;
}

// ==========================================================================
// 6. RENDERIZAÇÃO DA INTERFACE (UI Renderers)
// ==========================================================================

/**
 * Função mestra que atualiza todos os componentes visuais da aplicação.
 */
function renderApp() {
    renderStats();
    renderTasks();
}

/**
 * Atualiza o resumo numérico e a barra de progresso.
 */
function renderStats() {
    const total = AppState.tasks.length;
    const completed = AppState.tasks.filter(t => t.completed).length;
    const pending = total - completed;
    const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);

    // Atualiza contadores nas abas
    if (DOM.countAll) DOM.countAll.textContent = total;
    if (DOM.countPending) DOM.countPending.textContent = pending;
    if (DOM.countCompleted) DOM.countCompleted.textContent = completed;

    // Atualiza pílulas de estatísticas
    if (DOM.statTotal) DOM.statTotal.textContent = total;
    if (DOM.statPending) DOM.statPending.textContent = pending;
    if (DOM.statCompleted) DOM.statCompleted.textContent = completed;

    // Atualiza barra de progresso
    if (DOM.progressPercent) DOM.progressPercent.textContent = `${percentage}%`;
    if (DOM.progressBarFill) DOM.progressBarFill.style.width = `${percentage}%`;
    const progressContainer = document.getElementById('progress-bar-container');
    if (progressContainer) progressContainer.setAttribute('aria-valuenow', percentage);
}

/**
 * Renderiza a lista de tarefas no DOM.
 */
function renderTasks() {
    const tasksToDisplay = getFilteredAndSortedTasks();
    DOM.taskList.innerHTML = '';

    // Tratamento de Estado Vazio
    if (tasksToDisplay.length === 0) {
        DOM.emptyState.style.display = 'flex';
        
        if (AppState.searchQuery.trim() !== '') {
            DOM.emptyTitle.textContent = 'Nenhum resultado encontrado';
            DOM.emptySubtitle.textContent = `Não encontramos tarefas correspondentes a "${AppState.searchQuery}".`;
        } else if (AppState.filter === 'completed') {
            DOM.emptyTitle.textContent = 'Nenhuma tarefa concluída';
            DOM.emptySubtitle.textContent = 'Conclua tarefas da sua lista para vê-las aqui.';
        } else if (AppState.filter === 'pending') {
            DOM.emptyTitle.textContent = 'Tudo em dia! 🎯';
            DOM.emptySubtitle.textContent = 'Você não possui nenhuma tarefa pendente no momento.';
        } else {
            DOM.emptyTitle.textContent = 'Sua lista está limpa!';
            DOM.emptySubtitle.textContent = 'Adicione uma tarefa no formulário acima para começar a produzir.';
        }
        return;
    }

    DOM.emptyState.style.display = 'none';

    // Criação dos itens da lista
    tasksToDisplay.forEach(task => {
        const item = document.createElement('li');
        item.className = `task-item ${task.completed ? 'completed' : ''}`;
        item.setAttribute('data-id', task.id);

        // Informações sobre a Data de Entrega
        let dueDateBadgeHtml = '';
        if (task.dueDate) {
            const todayStr = new Date().toISOString().split('T')[0];
            let dateClass = 'badge-due-date';
            let labelPrefix = '';

            if (task.dueDate < todayStr && !task.completed) {
                dateClass += ' is-overdue';
                labelPrefix = 'Atrasada: ';
            } else if (task.dueDate === todayStr) {
                dateClass += ' is-today';
                labelPrefix = 'Hoje: ';
            }

            // Formatação amigável da data (DD/MM/AAAA)
            const [year, month, day] = task.dueDate.split('-');
            const formattedDate = `${day}/${month}/${year}`;

            dueDateBadgeHtml = `
                <span class="badge ${dateClass}" title="Data de vencimento">
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <rect x="3" y="4" width="18" height="18" rx="2"></rect>
                        <line x1="16" y1="2" x2="16" y2="6"></line>
                        <line x1="8" y1="2" x2="8" y2="6"></line>
                        <line x1="3" y1="10" x2="21" y2="10"></line>
                    </svg>
                    ${labelPrefix}${formattedDate}
                </span>
            `;
        }

        // Montagem do HTML do Item
        item.innerHTML = `
            <div class="task-main-col">
                <label class="custom-checkbox" aria-label="Marcar tarefa como ${task.completed ? 'pendente' : 'concluída'}">
                    <input type="checkbox" ${task.completed ? 'checked' : ''} class="task-checkbox" data-id="${task.id}">
                    <span class="checkbox-visual">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="20 6 9 17 4 12"></polyline>
                        </svg>
                    </span>
                </label>
                
                <div class="task-details">
                    <span class="task-title-text">${sanitizeHTML(task.title)}</span>
                    <div class="task-meta-tags">
                        <span class="badge badge-priority-${task.priority}">
                            ${getPriorityLabel(task.priority)}
                        </span>
                        <span class="badge badge-category">
                            ${sanitizeHTML(task.category)}
                        </span>
                        ${dueDateBadgeHtml}
                    </div>
                </div>
            </div>

            <div class="task-actions-col">
                <button type="button" class="btn-task-action btn-edit" data-id="${task.id}" title="Editar tarefa" aria-label="Editar tarefa">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                    </svg>
                </button>
                <button type="button" class="btn-task-action btn-delete" data-id="${task.id}" title="Excluir tarefa" aria-label="Excluir tarefa">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="3 6 5 6 21 6"></polyline>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    </svg>
                </button>
            </div>
        `;

        DOM.taskList.appendChild(item);
    });
}

// ==========================================================================
// 7. MODAL DE EDIÇÃO & FORMULÁRIOS
// ==========================================================================

/**
 * Abre o modal de edição preenchido com os dados da tarefa selecionada.
 * @param {string} id - Identificador único da tarefa.
 */
function openEditModal(id) {
    const task = AppState.tasks.find(t => t.id === id);
    if (!task) return;

    DOM.editId.value = task.id;
    DOM.editTitle.value = task.title;
    DOM.editCategory.value = task.category;
    DOM.editPriority.value = task.priority;
    DOM.editDate.value = task.dueDate || '';

    DOM.editModal.style.display = 'flex';
    DOM.editTitle.focus();
}

/**
 * Fecha o modal de edição.
 */
function closeEditModal() {
    DOM.editModal.style.display = 'none';
    DOM.editForm.reset();
}

// ==========================================================================
// 8. GERENCIADOR DE TEMAS & UTILITÁRIOS
// ==========================================================================

/**
 * Aplica o tema visual (light/dark) no elemento <html>.
 * @param {string} theme - 'light' ou 'dark'.
 */
function setTheme(theme) {
    AppState.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    StorageController.saveTheme(theme);
}

/**
 * Alterna dinamicamente entre tema claro e escuro.
 */
function toggleTheme() {
    const newTheme = AppState.theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    showToast(`Modo ${newTheme === 'dark' ? 'escuro' : 'claro'} ativado.`);
}

/**
 * Atualiza o cabeçalho com a data atual e saudação temporal.
 */
function updateHeaderInfo() {
    const now = new Date();

    // Data Formatada (Ex: Sexta-feira, 14 de Agosto)
    const options = { weekday: 'long', day: 'numeric', month: 'long' };
    const dateFormatted = now.toLocaleDateString('pt-BR', options);
    const capitalizedDate = dateFormatted.charAt(0).toUpperCase() + dateFormatted.slice(1);
    if (DOM.currentDateElem) DOM.currentDateElem.textContent = capitalizedDate;

    // Saudação temporal
    const hour = now.getHours();
    let greeting = 'Olá!';
    if (hour >= 5 && hour < 12) greeting = 'Bom dia! ☀️';
    else if (hour >= 12 && hour < 18) greeting = 'Boa tarde! 🌤️';
    else greeting = 'Boa noite! 🌙';

    if (DOM.dynamicGreetingElem) DOM.dynamicGreetingElem.textContent = greeting;
}

/**
 * Sanitiza strings para prevenir vulnerabilidades de Cross-Site Scripting (XSS).
 * @param {string} str - Texto a ser sanitizado.
 * @returns {string} Texto seguro para injeção no DOM.
 */
function sanitizeHTML(str) {
    if (!str) return '';
    const temp = document.createElement('div');
    temp.textContent = str;
    return temp.innerHTML;
}

/**
 * Retorna o rótulo descritivo da prioridade.
 * @param {string} priority - Chave de prioridade.
 * @returns {string} Rótulo legível.
 */
function getPriorityLabel(priority) {
    switch (priority) {
        case 'alta': return 'Alta';
        case 'media': return 'Média';
        case 'baixa': return 'Baixa';
        default: return 'Normal';
    }
}

/**
 * Exibe uma notificação Toast temporária e não intrusiva.
 * @param {string} message - Mensagem a ser exibida.
 * @param {number} duration - Duração em milissegundos.
 */
function showToast(message, duration = 3000) {
    if (!DOM.toastContainer) return;

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;

    DOM.toastContainer.appendChild(toast);

    setTimeout(() => {
        toast.style.transition = 'opacity 200ms ease, transform 200ms ease';
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(8px)';
        setTimeout(() => toast.remove(), 200);
    }, duration);
}

// ==========================================================================
// 9. ESCUTA DE EVENTOS (Event Listeners)
// ==========================================================================

function setupEventListeners() {
    // 1. Submissão do Formulário Principal de Nova Tarefa
    DOM.taskForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const title = DOM.inputTitle.value;
        const category = DOM.inputCategory.value;
        const priority = DOM.inputPriority.value;
        const dueDate = DOM.inputDate.value;

        if (title.trim() === '') return;

        addTask(title, category, priority, dueDate);

        DOM.taskForm.reset();
        DOM.inputPriority.value = 'media';
        DOM.inputCategory.value = 'Pessoal';
        DOM.inputTitle.focus();
    });

    // 2. Delegação de Eventos na Lista de Tarefas (Checkbox, Editar, Deletar)
    DOM.taskList.addEventListener('click', (e) => {
        const target = e.target;

        // Checkbox clicado
        if (target.classList.contains('task-checkbox')) {
            const taskId = target.getAttribute('data-id');
            toggleTaskCompletion(taskId);
            return;
        }

        // Botão de Deletar
        const deleteBtn = target.closest('.btn-delete');
        if (deleteBtn) {
            const taskId = deleteBtn.getAttribute('data-id');
            deleteTask(taskId);
            return;
        }

        // Botão de Editar
        const editBtn = target.closest('.btn-edit');
        if (editBtn) {
            const taskId = editBtn.getAttribute('data-id');
            openEditModal(taskId);
            return;
        }
    });

    // 3. Abas de Filtro de Status
    DOM.filterTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            DOM.filterTabs.forEach(t => {
                t.classList.remove('active');
                t.setAttribute('aria-selected', 'false');
            });

            tab.classList.add('active');
            tab.setAttribute('aria-selected', 'true');

            AppState.filter = tab.getAttribute('data-filter');
            renderTasks();
        });
    });

    // 4. Busca em Tempo Real
    DOM.searchInput.addEventListener('input', (e) => {
        AppState.searchQuery = e.target.value;
        DOM.clearSearchBtn.style.display = e.target.value ? 'block' : 'none';
        renderTasks();
    });

    DOM.clearSearchBtn.addEventListener('click', () => {
        DOM.searchInput.value = '';
        AppState.searchQuery = '';
        DOM.clearSearchBtn.style.display = 'none';
        DOM.searchInput.focus();
        renderTasks();
    });

    // 5. Seletor de Ordenação
    DOM.sortSelect.addEventListener('change', (e) => {
        AppState.sortBy = e.target.value;
        renderTasks();
    });

    // 6. Botão Limpar Concluídas
    DOM.btnClearCompleted.addEventListener('click', clearCompletedTasks);

    // 7. Alternador de Tema
    DOM.themeToggleBtn.addEventListener('click', toggleTheme);

    // 8. Modal de Edição (Submit e Fechamento)
    DOM.editForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const id = DOM.editId.value;
        const title = DOM.editTitle.value;
        const category = DOM.editCategory.value;
        const priority = DOM.editPriority.value;
        const dueDate = DOM.editDate.value;

        if (title.trim() === '') return;

        updateTask(id, {
            title: title.trim(),
            category,
            priority,
            dueDate
        });

        closeEditModal();
    });

    DOM.btnCloseModal.addEventListener('click', closeEditModal);
    DOM.btnCancelEdit.addEventListener('click', closeEditModal);

    // Fechar modal ao clicar fora do cartão
    DOM.editModal.addEventListener('click', (e) => {
        if (e.target === DOM.editModal) {
            closeEditModal();
        }
    });

    // 9. Atalhos Globais de Teclado
    document.addEventListener('keydown', (e) => {
        // Pressionar Escape fecha qualquer modal aberto
        if (e.key === 'Escape' && DOM.editModal.style.display === 'flex') {
            closeEditModal();
        }

        // Pressionar Ctrl+F ou "/" foca no campo de busca (se não estiver digitando em outro input)
        if ((e.key === '/' || (e.ctrlKey && e.key.toLowerCase() === 'f')) && 
            document.activeElement.tagName !== 'INPUT' && 
            document.activeElement.tagName !== 'SELECT' && 
            document.activeElement.tagName !== 'TEXTAREA') {
            e.preventDefault();
            DOM.searchInput.focus();
        }
    });
}

// ==========================================================================
// 10. INICIALIZAÇÃO DA APLICAÇÃO (Bootstrap)
// ==========================================================================

function initApp() {
    // 1. Carrega tema e aplica
    const theme = StorageController.loadTheme();
    setTheme(theme);

    // 2. Carrega tarefas salvas
    AppState.tasks = StorageController.loadTasks();

    // 3. Atualiza dados contextuais
    updateHeaderInfo();

    // 4. Configura ouvintes de eventos
    setupEventListeners();

    // 5. Primeira renderização da interface
    renderApp();

    console.log('TaskFlow inicializado com sucesso.');
}

// Executa a inicialização quando o DOM estiver pronto
document.addEventListener('DOMContentLoaded', initApp);
