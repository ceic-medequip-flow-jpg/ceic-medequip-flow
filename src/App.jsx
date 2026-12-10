import { lazy, Suspense, useState, useMemo, useEffect, useRef } from 'react';
import { Activity, Settings, LogOut, CheckCircle, AlertCircle, List, X, ChevronDown, Menu, ChevronLeft, ChevronRight, Briefcase, PackageOpen } from 'lucide-react';
import { supabase } from './supabaseClient';
import logoCeic from './assets/logo-ceic.png';
import { mapEquip, mapPedido, normUpper, DEBUG_LOGS, normalizeEquipmentTypeForDb, isTevCompressorType, sameText, splitTagList, buildMaintenanceNotes } from './utils/helpers';
import { LoginScreen } from './views/auth/LoginScreen';
import { SIDEBAR_ITEMS } from './constants/catalog';

// Carregamento sob demanda (Code Splitting por tela/perfil)
const OperatorDashboard = lazy(() => import('./views/operational/OperatorDashboard'));
const InventoryViewV2 = lazy(() => import('./views/operational/InventoryViewV2'));
const MyRequestsView = lazy(() => import('./views/assistencial/MyRequestsView'));
const AdminEntregaWrapper = lazy(() => import('./views/admin/AdminEntregaWrapper'));
const NewRequestForm = lazy(() => import('./views/assistencial/NewRequestForm'));
const ReturnView = lazy(() => import('./views/operational/ReturnView'));
const CleaningView = lazy(() => import('./views/operational/CleaningView'));
const MyAreaEquipmentView = lazy(() => import('./views/assistencial/MyAreaEquipmentView'));
const AdminOcorrencias = lazy(() => import('./views/admin/AdminOcorrencias'));
const AdminRemanejamento = lazy(() => import('./views/admin/AdminRemanejamento'));
const ShiftHandoverView = lazy(() => import('./views/admin/ShiftHandoverView'));
const AdminDashboard = lazy(() => import('./views/admin/AdminDashboard'));
const AdminFleetCRUD = lazy(() => import('./views/admin/AdminFleetCRUD'));
const AdminIndicators = lazy(() => import('./views/admin/AdminIndicators'));
const EngenhariaClinicaView = lazy(() => import('./views/admin/EngenhariaClinicaView'));
const SupportView = lazy(() => import('./views/assistencial/SupportView'));
const AdminSupportView = lazy(() => import('./views/admin/AdminSupportView'));
const AdminUsersView = lazy(() => import('./views/admin/AdminUsersView'));
const QuickInventoryView = lazy(() => import('./views/operational/QuickInventoryView'));
const AdminPlantonistasAuthView = lazy(() => import('./views/admin/AdminPlantonistasAuthView'));
const AdminConfigUtiView = lazy(() => import('./views/admin/AdminConfigUtiView'));
const ReservaMonitorView = lazy(() => import('./views/operational/ReservaMonitorView'));

function App() {
    const [userProfile, setUserProfile] = useState(null);
    const userProfileRef = useRef(null);
    useEffect(() => {
        userProfileRef.current = userProfile;
    }, [userProfile]);

    const triggerBrowserNotification = (title, body) => {
        if (!("Notification" in window) || Notification.permission !== "granted") return;
        const profileRole = String(userProfileRef.current?.role || '').toUpperCase();
        if (profileRole.includes('OPERACIONAL') || profileRole.includes('ASSISTENCIAL')) {
            try {
                new Notification(title, { body, icon: logoCeic });
            } catch (e) {
                console.error("Erro ao exibir notificação de navegador", e);
            }
        }
    };

    const [currentView, setCurrentView] = useState('login');
    const [isLoading, setIsLoading] = useState(true);
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
    const [expandedSidebarGroups, setExpandedSidebarGroups] = useState({
        'Gerencial': false,
        'Operacional': false,
        'Assistencial': false,
        'Sistema e Suporte': false,
        'Outros': false
    });

    const toggleSidebarGroup = (groupName) => {
        setExpandedSidebarGroups(prev => ({
            ...prev,
            [groupName]: !prev[groupName]
        }));
    };

    // =============================================================
    // MELHORIA (Relatório): Alerta sonoro no Operacional quando chega nova solicitação
    // - Toca um beep curto via WebAudio
    // - Possui controle (liga/desliga) e trava (throttle) para evitar repetição
    // =============================================================
    const [soundEnabled, setSoundEnabled] = useState(() => {
        try { return localStorage.getItem('ceic_sound_enabled') !== '0'; } catch { return true; }
    });
    const lastBeepRef = useRef(0);

    const playNewRequestBeep = () => {
        if (!soundEnabled) return;
        const now = Date.now();
        if (now - lastBeepRef.current < 5000) return; // throttle 5s
        lastBeepRef.current = now;
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            const ctx = new AudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = 880;
            gain.gain.value = 0.06;
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            setTimeout(() => { osc.stop(); ctx.close(); }, 160);
        } catch (e) { }
    };

    useEffect(() => {
        try { localStorage.setItem('ceic_sound_enabled', soundEnabled ? '1' : '0'); } catch { }
    }, [soundEnabled]);
    const [inventory, setInventory] = useState([]);
    const inventoryRef = useRef([]);
    useEffect(() => { inventoryRef.current = inventory; }, [inventory]);
    const [requests, setRequests] = useState([]);
    const requestsRef = useRef([]);
    useEffect(() => { requestsRef.current = requests; }, [requests]);
    const [ventilatoryCatalog, setVentilatoryCatalog] = useState([]);
    const [generalCatalog, setGeneralCatalog] = useState([]);
    const [fullCatalog, setFullCatalog] = useState([]);
    const [unidades, setUnidades] = useState([]);

    // =========================================================
    // MOTORES DE LOGS PARA HISTÓRICOS E DASHBOARDS (BI)
    // =========================================================
    const registrarLogPedido = async (pedidoId, statusAnterior, statusNovo) => {
        try {
            await supabase.from('logs_pedidos').insert([{
                pedido_id: pedidoId,
                status_anterior: statusAnterior ? String(statusAnterior).toLowerCase() : null,
                status_novo: statusNovo ? String(statusNovo).toLowerCase() : null,
                responsavel_badge: userProfile?.login || 'SISTEMA'
            }]);
        } catch (err) {
            console.error("Falha silenciosa ao gravar log_pedido:", err);
        }
    };

    const registrarLogMovimentacao = async (equipamentoId, origem, destino, pacienteMv, nomeUsuario = null, observacoes = null) => {
        try {
            let responsavelStr = userProfile?.login || 'SISTEMA';
            if (nomeUsuario) {
                responsavelStr = `${responsavelStr}::${nomeUsuario}`;
            }

            const payload = {
                equipamento_id: equipamentoId,
                setor_origem: origem || 'CEIC',
                setor_destino: destino,
                paciente_mv: pacienteMv || null,
                responsavel_badge: responsavelStr
            };
            if (observacoes) {
                payload.observacoes = observacoes;
            }

            const { error } = await supabase.from('log_movimentacao_equipamentos').insert([payload]);
            if (error && error.code === '42703') {
                console.warn('Coluna observacoes não existe, ignorando observações...');
                delete payload.observacoes;
                await supabase.from('log_movimentacao_equipamentos').insert([payload]);
            }
        } catch (err) {
            console.error("Falha silenciosa ao gravar log_movimentacao:", err);
        }
    };

    const availableLocations = useMemo(() => {
        const locs = Array.from(new Set(inventory.map(i => i.location).filter(Boolean))).sort();
        return locs.length > 0 ? locs : ['CEIC', 'Ag. Preventiva', 'Engenharia Clínica', 'Higienização CEIC', '03DN', '03DS', '04GN', '04GS', '04CC', '04DN', '04DS', 'Centro Cirúrgico'];
    }, [inventory]);

    const equipmentCatalog = useMemo(() => ({
        GERAIS: { label: "Equipamentos Gerais", accessoryItems: ["Espaçador / Aeropuff", "Célula de Capnografia", "20 Sacos para acondicionamento de circuitos (saco infectante)"] },
        VENTILATORIA: {
            label: "ASSISTÊNCIA VENTILATÓRIA",
            types: {
                "VENTILADOR PULMONAR NAO INVASIVO": {
                    accessories: ["Circuito", "Circuito BPAP", "Circuito CPAP", "Máscara Orofacial (sem válvula exalatória)", "Máscara Orofacial (com válvula exalatória)", "Máscara Performax (sem válvula exalatória - azul)", "Máscara Performax (com válvula exalatória - branca/laranja)", "Máscara Nasal"]
                },
                "VENTILADOR PULMONAR INVASIVO": {
                    accessories: ["Aeroneb", "Circuito para umidificação passiva", "Circuito de umidificação ativa", "Espaçador retrátil (aeropuff)", "Outros"]
                },
                "Backup - Ventilador Mecânico Invasivo": {
                    accessories: []
                },
                "ALTO FLUXO": {
                    accessories: ["Circuito Adulto", "Circuito Infantil", "Cânula nasal Adulto P", "Cânula nasal Adulto M", "Cânula nasal Adulto G", "Cânula de interface para TQT", "Cânula nasal Infantil (Roxa - até 20L/min)", "Cânula nasal Pediátrica (Verde - até 25L/min)"]
                },
                "GERADOR DE FLUXO": {
                    accessories: ["Circuito Adulto", "Circuito Infantil", "Cânula nasal Adulto P", "Cânula nasal Adulto M", "Cânula nasal Adulto G", "Cânula de interface para TQT", "Cânula nasal Infantil (Roxa - até 20L/min)", "Cânula nasal Pediátrica (Verde - até 25L/min)"]
                },
                "CASSETE EXPIRATORIO": { accessories: [] },
                "VENTILOMETRO": { accessories: [] }
            }
        }
    }), []);

    // Abstração de banco removida conforme as regras.
    useEffect(() => {
        // Carrega os dados iniciais do inventário e requisições ao iniciar a aplicação.
        const fetchInitialData = async () => {
            setIsLoading(true);
            // Busca equipamentos
            try {
                const { data: eqData, error: eqError } = await supabase.from('equipamentos').select('*');

                if (eqData && !eqError) {
                    const formatado = (eqData || []).map(item => ({
                        ...item,
                        patient_mv: item.patient_mv,
                        in_use_since: item.in_use_since
                    }));
                    setInventory(formatado.map(mapEquip).filter(Boolean));
                } else if (eqError) {
                    console.error("Erro ao buscar equipamentos:", eqError);
                }
            } catch (err) {
                console.error('Erro de conexão ao buscar equipamentos', err);
            }

            // Busca pedidos
            try {
                const { data: reqData, error: reqError } = await supabase.from('pedidos').select('*, catalogo_equipamentos(instrucao_devolucao)').order('created_at', { ascending: false }).limit(2000);
                if (reqData && !reqError) {
                    setRequests((reqData || []).map(mapPedido).filter(Boolean));
                } else if (reqError) {
                    console.error("Erro ao buscar pedidos:", reqError);
                }
            } catch (err) {
                console.error('Erro de conexão ao buscar pedidos', err);
            }

            try {
                const { data: catData, error: catError } = await supabase
                    .from('catalogo_equipamentos')
                    .select('*');

                if (catData && !catError) {
                    setFullCatalog(catData);
                    const normUpper = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
                    setGeneralCatalog(catData.filter(i => !normUpper(i.categoria).includes('VENTILATORIA')));
                    setVentilatoryCatalog(catData.filter(i => normUpper(i.categoria).includes('VENTILATORIA')));
                }
                else if (catError) console.error("Erro ao buscar catalogo_equipamentos:", catError);
            } catch (err) {
                console.error('Erro de conexão ao buscar catalogo_equipamentos', err);
            }
            try {
                const { data: uniData, error: uniError } = await supabase.from('ceic_usuarios').select('login, nome').order('login', { ascending: true });
                if (uniData && !uniError) {
                    setUnidades(uniData);
                } else if (uniError) {
                    console.error("Erro ao buscar unidades:", uniError);
                }
            } catch (err) {
                console.error("Erro de conexão ao buscar unidades", err);
            }

            setIsLoading(false);
        };

        fetchInitialData();

        // Subscrevendo eventos Realtime para as tabelas
        // Subscrição do Supabase Realtime para sincronização das tabelas instântaneamente entre os clientes.
        const equipamentosChannel = supabase.channel('custom-equipamentos-channel')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'equipamentos' }, (payload) => {
                if (DEBUG_LOGS) console.log('Realtime Equipamentos:', payload);

                if (payload.eventType === 'INSERT') {
                    const nextItem = mapEquip(payload.new);
                    setInventory(prev => {
                        if (!nextItem || prev.find(i => i.id === payload.new.id)) return prev;
                        return [...prev, nextItem];
                    });
                } else if (payload.eventType === 'UPDATE') {
                    const nextItem = mapEquip(payload.new);
                    setInventory(prev => prev.map(item => item.id === payload.new.id ? nextItem : item));
                } else if (payload.eventType === 'DELETE') {
                    setInventory(prev => prev.filter(item => item.id !== payload.old.id));
                }
            })
            .subscribe();

        const pedidosChannel = supabase.channel('custom-pedidos-channel')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'pedidos' }, (payload) => {
                if (DEBUG_LOGS) console.log('Realtime Pedidos:', payload);
                if (payload.eventType === 'INSERT') {
                    const nextItem = mapPedido(payload.new);
                    setRequests(prev => {
                        if (!nextItem || prev.find(i => i.id === payload.new.id)) return prev;
                        return [nextItem, ...prev];
                    });
                } else if (payload.eventType === 'UPDATE') {
                    const nextItem = mapPedido(payload.new);
                    setRequests(prev => prev.map(item => item.id === payload.new.id ? nextItem : item));

                    const oldReq = requestsRef.current.find(req => req.id === payload.new.id);
                    if (oldReq) {
                        if (nextItem.notificationTime && oldReq.notificationTime !== nextItem.notificationTime) {
                            triggerBrowserNotification(
                                'Orientação do Operacional',
                                nextItem.notificationMessage || 'Você tem uma nova orientação sobre o pedido.'
                            );
                        }
                    }
                } else if (payload.eventType === 'DELETE') {
                    setRequests(prev => prev.filter(item => item.id !== payload.old.id));
                }
            })
            .subscribe();

        return () => {
            supabase.removeChannel(equipamentosChannel);
            supabase.removeChannel(pedidosChannel);
        };
    }, []);

    const [notification, setNotification] = useState(null);
    const notificationTimeoutRef = useRef(null);

    const [triageData, setTriageData] = useState(null);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

    const showNotification = (type, message) => {
        setNotification({ type, message });
        if (notificationTimeoutRef.current) clearTimeout(notificationTimeoutRef.current);
        notificationTimeoutRef.current = setTimeout(() => setNotification(null), 7000);
        triggerBrowserNotification('Notificação CEIC', message);
    };

    const handleLogin = (profile) => {
        setUserProfile(profile);

        // Solicita permissão de notificação no navegador ao fazer login
        if ("Notification" in window && Notification.permission !== "granted" && Notification.permission !== "denied") {
            Notification.requestPermission().catch(console.error);
        }
        const p = String(profile.role).toUpperCase();
        if (p === 'ASSISTENCIAL') {
            if (String(profile.login).toUpperCase() === '09B2') setCurrentView('meus_pedidos');
            else setCurrentView('nova_solicitacao');
        }
        else if (p === 'OPERACIONAL') setCurrentView('dashboard');
        else if (p === 'GESTAO' || p === 'GERENCIAL') setCurrentView('admin_dashboard');
        else if (p === 'ADMIN') setCurrentView('admin_users');
        else if (p === 'TESTE' || p === 'ADMIN_TESTE') setCurrentView('admin_frota');
        else setCurrentView('login');
    };

    const handleLogout = () => { setUserProfile(null); setCurrentView('login'); };

    // Manipuladores de eventos (Handlers) para ações de interface dos usuários.

    const handleAddEquipment = async (newItem) => {
        try {
            const tagStr = String(newItem.tag || '').trim().toUpperCase();
            const typeStr = String(newItem.type || '').trim().toUpperCase();

            const { data: activeEquipment, error: activeCheckError } = await supabase
                .from('equipamentos')
                .select('id, tag, status')
                .eq('tag', tagStr)
                .in('status', ['available', 'in_use'])
                .limit(1);

            if (activeCheckError) throw activeCheckError;
            if (activeEquipment && activeEquipment.length > 0) {
                throw new Error('REGRA_NEGOCIO_EQUIPAMENTO_ATIVO_DUPLICADO: já existe equipamento ativo com esta TAG.');
            }

            const { data, error } = await supabase
                .from('equipamentos')
                .insert([{
                    tag: tagStr,
                    type: typeStr,
                    model: String(newItem.model || '').trim(),
                    status: String(newItem.status || 'available').trim().toLowerCase(),
                    location: String(newItem.location || 'CEIC').trim(),
                    specific_location: null,
                    patient_mv: null,
                    in_use_since: null
                }])
                .select();

            if (error || !data || data.length === 0) {
                throw new Error('Operação não persistiu no banco');
            }
            showNotification('success', `Equipamento ${tagStr} inserido na frota.`);
        } catch (error) {
            console.error("Erro handleAddEquipment:", error);
            showNotification('error', `Erro ao adicionar: ${error.message}`);
        }
    };

    const handleEditEquipment = async (id, updatedData) => {
        try {
            const tagStr = String(updatedData.tag || '').trim().toUpperCase();
            const typeStr = String(updatedData.type || '').trim().toUpperCase();

            const { data, error } = await supabase
                .from('equipamentos')
                .update({
                    tag: tagStr,
                    type: typeStr,
                    model: String(updatedData.model || '').trim(),
                    status: String(updatedData.status || '').trim().toLowerCase(),
                    location: String(updatedData.location || '').trim()
                })
                .eq('id', id)
                .select();

            if (error || !data || data.length === 0) {
                throw new Error('Operação não persistiu no banco');
            }
            showNotification('success', 'Dados do equipamento atualizados.');
        } catch (error) {
            console.error("Erro handleEditEquipment:", error);
            showNotification('error', `Erro ao atualizar: ${error.message}`);
        }
    };

    const handleDeleteEquipment = async (id) => {
        try {
            const { data, error } = await supabase
                .from('equipamentos')
                .delete()
                .eq('id', id)
                .select();

            if (error || !data || data.length === 0) {
                throw new Error('Operação não persistiu no banco');
            }
            showNotification('success', 'Equipamento inativado e removido da frota do sistema.');
        } catch (error) {
            console.error("Erro handleDeleteEquipment:", error);
            showNotification('error', `Erro ao excluir: ${error.message}`);
        }
    };

    const handleCreateRequest = async (requestData) => {
        try {
            const normalizedEquipmentType = normalizeEquipmentTypeForDb(requestData.equipmentType || 'Não Informado');

            const payloadFormatado = {
                status: 'pending',
                kind: requestData.kind || 'rotina',
                equipment_type: requestData.equipmentType || requestData.equipment_type || normalizedEquipmentType,
                catalogo_id: requestData?.catalogo_id || null,

                // O SETOR DEVE INCLUIR O CÓDIGO DO LOGIN (Ex: 04CC - ENF. RETAG...)
                sector: requestData.sector
                    ? (unidades?.find(u => u.login === requestData.sector) ? `${requestData.sector} - ${unidades.find(u => u.login === requestData.sector).nome}` : requestData.sector)
                    : ((userProfile?.login && userProfile?.name ? `${userProfile.login} - ${userProfile.name}` : userProfile?.name) || userProfile?.sector || 'Não Informado'),

                // AQUI PEGAMOS EXATAMENTE O QUE FOI DIGITADO NO FORMULÁRIO (Sem usar userProfile)
                requester_name: requestData.requesterName || requestData.solicitante || requestData.collaboratorName || requestData.nomeSolicitante || 'Não Informado',
                requester_badge: requestData.requesterBadge || requestData.matricula || requestData.badge || requestData.collaboratorBadge || 'Não Informado',
                extension: requestData.extension || requestData.ramal || '-',

                accessories: requestData.accessories || null,
                patient_name: requestData.patientName || requestData.nomePaciente || null,
                patient_mv: requestData.patientMV || requestData.patientMv || requestData.mv || null,
                patient_bed: requestData.patientBed || requestData.leito || null,
                is_urgent: !!requestData?.isUrgent,
                tev_priority: requestData.tevPriority || null,
                tev_group: requestData.tevGroup || null
            };

            const { data, error } = await supabase.from('pedidos').insert([payloadFormatado]).select().single();

            if (error) {
                console.error('Erro Supabase Insert:', error);
                throw error;
            }

            if (!data) {
                throw new Error('OPERACAO_NAO_PERSISTIU_PEDIDO: Sem dados de retorno.');
            }

            // GRAVAÇÃO DO LOG: Entrada do pedido pendente no sistema
            if (data) {
                await registrarLogPedido(data.id, null, 'pending');
            }

            const pedidoPersistido = mapPedido(data);

            setRequests(function (prev) {
                const exists = prev.some(function (p) { return p.id === pedidoPersistido.id; });
                if (exists) return prev;
                return [pedidoPersistido, ...prev];
            });

            showNotification('success', 'Solicitação enviada com sucesso!');
            setCurrentView('meus_pedidos');

        } catch (error) {
            console.error('Erro detalhado em handleCreateRequest:', error);
            showNotification('error', `Falha ao enviar pedido: ${error.message || 'Erro desconhecido'}`);
        }
    };

    const handleDirectDelivery = async (deliveryData) => {
        try {
            const { tag, destinationSector, patientMV, patientBed, patientName } = deliveryData;

            const equipment = inventory.find(e => normUpper(e.tag) === normUpper(tag));
            if (!equipment) {
                showNotification('error', `Equipamento com TAG ${tag} não encontrado no inventário.`);
                return;
            }
            if (!['CEIC', 'ESTOQUE CENTRAL'].includes(equipment.location) || !['available', 'in_use', 'allocated'].includes(equipment.status)) {
                showNotification('error', `Equipamento ${tag} não está disponível na CEIC (Local: ${equipment.location}, Status: ${equipment.status}).`);
                return;
            }

            const now = new Date().toISOString();

            const dbPayload = {
                status: 'in_transfer',
                kind: 'equipment_request',
                equipment_type: equipment.type || equipment.model || 'EQUIPAMENTO',
                requester_name: userProfile?.name || 'Gestão CEIC',
                requester_badge: userProfile?.login || '00000',
                sector: destinationSector,
                is_urgent: false,
                patient_name: patientName || '',
                patient_bed: patientBed || '',
                patient_mv: patientMV || '',
                equipment_tag: equipment.tag
            };

            const { data, error } = await supabase.from('pedidos').insert([dbPayload]).select();
            if (error) throw error;
            const newReq = mapPedido(data[0]);

            const invPayload = {
                status: 'in_transfer',
                transfer_to: destinationSector,
                transfer_to_bed: patientBed,
                patient_name: patientName,
                patient_mv: patientMV
            };
            const { error: invError } = await supabase.from('equipamentos').update(invPayload).eq('id', equipment.id);
            if (invError) throw invError;

            await registrarLogMovimentacao(equipment.tag, equipment.type, 'Entrega Direta (CEIC)', destinationSector, userProfile?.name || 'Gestão', userProfile?.login || '0000');

            setRequests(prev => [...prev, newReq]);
            const updatedEquip = { ...equipment, ...invPayload };
            setInventory(prev => prev.map(e => e.id === equipment.id ? updatedEquip : e));

            showNotification('success', 'Entrega direta realizada com sucesso!');
        } catch (error) {
            console.error('Erro na entrega direta:', error);
            showNotification('error', `Falha ao realizar entrega: ${error.message}`);
        }
    };

    const handleFulfillRequest = async (request, tagInput) => {
        const isAccessoryOnly = String(request.equipmentType || '').trim().toUpperCase() === 'APENAS ACESSÓRIOS' || String(request.equipmentType || '').trim().toUpperCase() === 'APENAS ACESSORIOS';

        if (isAccessoryOnly) {
            try {
                const arrivalTime = new Date().toISOString();
                const { data, error } = await supabase
                    .from('pedidos')
                    .update({
                        status: 'in_transfer',
                        equipment_tag: 'ACESSÓRIOS (S/ TAG)',
                        arrival_time: arrivalTime,
                        fulfilled_at: new Date().toISOString()
                    })
                    .eq('id', request.id)
                    .select();

                if (error || !data || data.length === 0) throw new Error('Falha ao atualizar pedido de acessórios');

                await registrarLogPedido(request.id, request.status, 'in_transfer');

                const updatedReq = mapPedido(data[0]);
                setRequests(prev => prev.map(r => r.id === request.id ? updatedReq : r));

                showNotification('success', 'Entrega de acessórios registrada com sucesso!');
            } catch (error) {
                showNotification('error', `Falha ao registrar entrega: ${error.message}`);
            }
            return;
        }

        if (!tagInput || tagInput.length === 0) {
            showNotification('error', 'Por favor, insira a(s) TAG(s) do equipamento.');
            return;
        }

        const tagsArray = Array.isArray(tagInput) ? tagInput : [tagInput];
        const equipmentsToAssign = [];
        const cleanedTagsForDb = [];

        // Extrai e normaliza os tipos de equipamento requeridos para validação estrutural.
        let expectedTypes = [];
        const normEqType = normUpper(request.equipmentType);
        if (normEqType.includes('CAPNOGRAFIA')) {
            expectedTypes = ['MODULO DE CAPNOGRAFIA', 'CABO DE CAPNOGRAFIA', 'CELULA DE CAPNOGRAFIA'];
        } else if (normEqType === 'ALTO FLUXO') {
            expectedTypes = ['ALTO FLUXO', 'UMIDIFICADOR'];
        } else if (normEqType === 'MONITOR DE TRANSPORTE') {
            expectedTypes = ['MONITOR DE TRANSPORTE', 'MODULO MULTIPARAMETRICO'];
        } else if (normEqType === 'VENTILADOR PULMONAR INVASIVO' || normEqType.includes('BACKUP - VENTILADOR MEC')) {
            expectedTypes = ['VENTILADOR PULMONAR INVASIVO'];

            // Verifica se o modelo requer cassete usando a tag do ventilador (primeiro item em tagsArray)
            let needsCassete = false;
            const ventTag = tagsArray[0];
            if (ventTag) {
                const ventItem = inventory.find(i => normUpper(i.tag) === normUpper(ventTag));
                if (ventItem) {
                    const cleanModel = normUpper(ventItem.model || '').replace(/[\s-]/g, '');
                    if (cleanModel.includes('SERVOI') || cleanModel.includes('SERVOS') || cleanModel.includes('SERVOC')) {
                        needsCassete = true;
                    }
                }
            }
            if (needsCassete) {
                expectedTypes.push('CASSETE EXPIRATORIO');
            }

            const hasUmidificacaoAtiva = Array.isArray(request.accessories) && request.accessories.some(a => normUpper(a).includes('UMIDIFICACAO ATIVA'));
            if (hasUmidificacaoAtiva) expectedTypes.push('UMIDIFICADOR');
        } else {
            expectedTypes = [normEqType];
        }

        for (let i = 0; i < tagsArray.length; i++) {
            const cleanTag = normUpper(tagsArray[i]);
            if (!cleanTag) continue;

            // Validação de Segurança: Impede a inserção de TAG idêntica em múltiplas posições.
            if (cleanedTagsForDb.includes(cleanTag)) {
                showNotification('error', `A TAG ${cleanTag} foi inserida em duplicidade neste pedido.`);
                return;
            }

            cleanedTagsForDb.push(cleanTag);

            const equipment = inventory.find(eq => normUpper(eq.tag) === cleanTag);

            if (!equipment) {
                showNotification('error', `TAG inválida: ${cleanTag}`);
                return;
            }

            if (equipment.status !== 'available') {
                const statusLabel = {
                    in_use: 'em uso',
                    allocated: 'em uso',
                    pickup_requested: 'com devolução solicitada (aguardando recolhimento)',
                    cleaning: 'em higienização',
                    maintenance: 'em manutenção',
                    preventive: 'retido para preventiva'
                }[equipment.status] || equipment.status;
                showNotification('error', `A TAG ${cleanTag} não pode ser entregue porque está ${statusLabel}.`);
                return;
            }

            // Validação de Segurança: Assegura correspondência exata entre equipamento escaneado e requisito.
            const nomeBanco = normUpper(equipment.type);
            let baseExpected = expectedTypes[i] || expectedTypes[0];
            const nomeEsperado = normUpper(baseExpected);

            const tipoBate = nomeBanco === nomeEsperado;

            if (!tipoBate) {
                showNotification('error', `A TAG ${cleanTag} é de um(a) "${equipment.type}", mas o pedido exige "${expectedTypes[i] || expectedTypes[0]}".`);
                return;
            }

            if (equipment.preventiveScheduled) {
                showNotification('error', `ATENÇÃO: O equipamento ${cleanTag} está retido para Preventiva!`);
                return;
            }

            equipmentsToAssign.push(equipment);
        }

        if (equipmentsToAssign.length === 0) return;

        let specLoc = request.patientBed || null;
        if (isTevCompressorType(request.equipmentType) && sameText(request.sector || request.unit, 'Centro Cirúrgico')) {
            specLoc = request.destinyUnitBed || null;
        }


        try {
            const arrivalTime = new Date().toISOString();
            const destinationSector = request.requesterBadge || request.sector || request.login;
            const { data, error } = await supabase
                .from('pedidos')
                .update({
                    status: 'in_transfer',
                    equipment_tag: cleanedTagsForDb.join(', '),
                    arrival_time: arrivalTime,
                    fulfilled_at: new Date().toISOString()
                })
                .eq('id', request.id)
                .select();

            if (error || !data || data.length === 0) {
                throw new Error('Operação não persistiu no banco de pedidos');
            }

            // LOG DO PEDIDO: Transição de status na fila
            await registrarLogPedido(request.id, request.status, 'in_transfer');

            // BLINDAGEM: Update na tabela equipamentos com a coluna status e a nova location
            const { error: eqError } = await supabase
                .from('equipamentos')
                .update({
                    status: 'allocated',
                    location: request.requesterBadge || request.sector || request.login,
                    patient_mv: request.patient_mv || null,
                    patient_name: request.patientName || null, // <--- ADICIONE ESTA LINHA
                    in_use_since: new Date().toISOString()
                })
                .in('id', equipmentsToAssign.map(eq => eq.id));

            if (eqError) {
                console.error('Erro estrito no update de equipamentos:', eqError);
                throw new Error(`Falha ao atualizar estoque: ${eqError.message}`);
            }

            // LOG DE MOVIMENTAÇÃO: Grava a saída física de cada equipamento da CEIC para a enfermaria
            for (const eq of equipmentsToAssign) {
                await registrarLogMovimentacao(
                    eq.id,
                    eq.location, // Origem (Ex: CEIC)
                    request.requesterBadge || request.sector || 'UNIDADE', // Destino
                    request.patient_mv,
                    request.requesterName
                );
            }

            // Atualiza estado local de pedidos
            const updatedReq = mapPedido(data[0]);
            setRequests(prev => prev.map(r => r.id === request.id ? updatedReq : r));

            // Atualiza inventário local
            setInventory(prev => prev.map(eq =>
                equipmentsToAssign.some(e => e.id === eq.id)
                    ? { ...eq, status: 'allocated', location: request.requesterBadge || request.sector || request.login, patient_mv: request.patient_mv || null, in_use_since: new Date().toISOString() }
                    : eq
            ));

            showNotification('success', cleanedTagsForDb.length > 1 ? 'Equipamentos vinculados com sucesso!' : `Equipamento ${cleanedTagsForDb[0]} vinculado com sucesso!`);
        } catch (error) {
            console.error("Erro ao confirmar:", error);
            showNotification('error', `Falha ao salvar no banco: ${error.message}`);
        }
    };

    const handleUpdateTransportTimes = async (requestId, times) => {
        try {
            const dbTimes = {};
            const { data, error } = await supabase
                .from('pedidos')
                .update(dbTimes)
                .eq('id', requestId)
                .select();

            if (error || !data || data.length === 0) {
                throw new Error('Operação não persistiu no banco');
            }

            const updatedReq = mapPedido(data[0]);
            setRequests(prev => prev.map(r => r.id === requestId ? updatedReq : r));

            showNotification('success', 'Tempos de transporte gravados com sucesso!');
        } catch (error) {
            console.error('Erro ao atualizar tempos de transporte:', error);
            showNotification('error', `Erro ao gravar tempos: ${error.message}`);
        }
    };

    const handleProcessPickup = async (request) => {
        try {
            setTriageData({
                pedidoId: request.id, // Armazena o ID do pedido para finalizá-lo APENAS no check-in
                tag: request.equipmentTag, type: request.equipmentType, hasDefect: request.problemReported === 'Sim',
                defectDesc: request.problemDescription
            });
            setCurrentView('triagem');
        } catch (error) {
            console.error('Erro ao processar retirada:', error);
            showNotification('error', `Erro ao processar retirada: ${error.message}`);
        }
    };

    const handleClaimPickup = async (requestId, collaboratorName) => {
        try {
            const { data, error } = await supabase
                .from('pedidos')
                .update({ claimed_by: collaboratorName })
                .eq('id', requestId)
                .select();

            if (error || !data || data.length === 0) {
                throw new Error('Operação não persistiu no banco');
            }

            setRequests(prev => prev.map(r => r.id === requestId ? { ...r, claimedBy: collaboratorName } : r));
            showNotification('success', `Aviso de retirada registrado para ${collaboratorName}.`);
        } catch (error) {
            showNotification('error', `Erro ao registrar aviso de retirada: ${error.message}`);
        }
    };

    const handleCancelRequest = async (requestId, cancelData) => {
        try {
            const pedidoOriginal = requests.find(r => r.id === requestId);

            const { data, error } = await supabase
                .from('pedidos')
                .update({
                    status: 'cancelled',
                    cancel_name: cancelData?.cancelName || userProfile?.name || 'Operacional',
                    cancel_badge: cancelData?.cancelBadge || userProfile?.login || 'N/A',
                    cancel_reason: cancelData?.cancelReason || 'Sem motivo informado'
                })
                .eq('id', requestId)
                .select();

            if (error || !data || data.length === 0) {
                throw new Error('Operação não persistiu no banco');
            }

            // LOG DO PEDIDO: Registra a saída forçada do fluxo
            await registrarLogPedido(requestId, pedidoOriginal?.status || 'pending', 'cancelled');

            // SE FOI UM CANCELAMENTO DE DEVOLUÇÃO, REVERTER O STATUS DO EQUIPAMENTO PARA 'allocated'
            if (pedidoOriginal && (pedidoOriginal.kind === 'recolhimento' || pedidoOriginal.kind === 'return_pickup' || pedidoOriginal.status === 'pickup_requested')) {
                const tagsToRevert = splitTagList(pedidoOriginal.equipmentTag);
                if (tagsToRevert.length > 0) {
                    const { error: eqError } = await supabase
                        .from('equipamentos')
                        .update({ status: 'allocated' })
                        .in('tag', tagsToRevert);

                    if (eqError) {
                        console.error('Erro ao reverter status do equipamento:', eqError);
                    } else {
                        // Atualiza estado local
                        setInventory(prev => prev.map(eq =>
                            tagsToRevert.includes(normUpper(eq.tag)) ? { ...eq, status: 'allocated' } : eq
                        ));
                    }
                }
            }

            const updatedReq = mapPedido(data[0]);
            setRequests(prev => prev.map(r => r.id === requestId ? updatedReq : r));

            showNotification('success', 'Solicitação cancelada com sucesso.');
        } catch (error) {
            console.error('Erro ao cancelar solicitação:', error);
            showNotification('error', `Erro ao cancelar: ${error.message}`);
        }
    };

    const handleWaitlistRequester = async (requestId) => {
        try {
            const { data, error } = await supabase
                .from('pedidos')
                .update({
                    status: 'waitlisted',
                    is_waitlisted: true,
                    waitlist_time: new Date().toISOString()
                })
                .eq('id', requestId)
                .select();

            if (error || !data || data.length === 0) {
                throw new Error('Operação não persistiu no banco');
            }

            const updatedReq = mapPedido(data[0]);
            setRequests(prev => prev.map(r => r.id === requestId ? updatedReq : r));

            showNotification('success', 'Pedido em fila de espera!');
        } catch (error) {
            console.error('Erro ao colocar em fila de espera:', error);
            showNotification('error', `Erro ao colocar em espera: ${error.message}`);
        }
    };

    const handleNotifyRequester = async (requestId, message, type) => {
        try {
            const notificationTime = new Date().toISOString();

            // Prepara as atualizações básicas da notificação
            const updates = {
                notification_message: message,
                notification_type: type,
                notification_time: notificationTime
            };

            // A MÁGICA AQUI: Se a CEIC avisa que vai entregar ou que é para buscar,
            // o sistema entende que a espera acabou e tira o pedido da fila!
            if (type === 'delivery' || type === 'pickup') {
                updates.is_waitlisted = false;
                updates.status = 'pending'; // Retorna ao status normal de pendência
            }

            const { data, error } = await supabase
                .from('pedidos')
                .update(updates)
                .eq('id', requestId)
                .select();

            if (error || !data || data.length === 0) {
                throw new Error('Operação não persistiu no banco');
            }

            // Atualiza estado local para refletir a mensagem no card imediatamente
            const updatedReq = mapPedido(data[0]);
            setRequests(prev => prev.map(r => r.id === requestId ? updatedReq : r));

            showNotification('success', 'Notificação enviada com sucesso!');
        } catch (error) {
            console.error('Erro ao enviar notificação:', error);
            showNotification('error', `Erro ao enviar notificação: ${error.message}`);
        }
    };

    const handleReturnByTag = async ({ tag, hasDefect, defectDescription, returnedAllAccessories, unitNotified, patientDamage, notificationNumber, collaboratorName }) => {
        const cleanTag = normUpper(tag);
        const item = inventory.find(i => normUpper(i.tag) === cleanTag);

        if (!item || !item.id) {
            console.error("Item ou ID não encontrado para a TAG:", tag);
            showNotification('error', 'Erro: ID do equipamento não localizado no sistema.');
            return false;
        }

        if (item.status === 'cleaning' || item.status === 'maintenance') {
            showNotification('error', `A TAG ${item.tag} já está em ${item.status === 'cleaning' ? 'higienização' : 'manutenção'}.`);
            return false;
        }

        const nextStatus = hasDefect ? 'maintenance' : 'cleaning';
        const nextLocation = hasDefect ? 'Engenharia Clínica' : 'Higienização CEIC';

        const supabaseUpdates = {
            status: nextStatus,
            location: nextLocation,
            // CORREÇÃO: Limpando o paciente no Supabase ao dar entrada na Triagem
            patient_mv: null,
            patient_name: null,
            in_use_since: null,
            // CORREÇÃO: Forçando limpeza de qualquer estado de transferência zumbi ou alocação (Prevalência da CEIC)
            specific_location: null,
            transfer_status: null,
            transfer_to: null,
            transfer_to_bed: null
        };

        const localUpdates = {
            ...supabaseUpdates,
            previousLocation: item.location || 'Não informado',
            specificLocation: null,
            returnDate: new Date().toISOString(),
            returnedAllAccessories: !!returnedAllAccessories,
            transferStatus: null,
            transferTo: null,
            transferToBed: null,
            transferBy: null,
            transferRejected: false,
            patient_mv: null,
            patientName: null,
            in_use_since: null
        };

        if (hasDefect) {
            const combinedNotes = buildMaintenanceNotes({
                defectDescription: defectDescription ?? '',
                notificationNumber: unitNotified ? (notificationNumber || 'Registrada') : '',
                serviceRequestNumber: '',
                patientDamage: !!patientDamage
            });

            supabaseUpdates.maintenance_notes = combinedNotes;

            const defectData = {
                defectdescription: defectDescription ?? '',
                unitnotified: !!unitNotified,
                notificationnumber: unitNotified ? (notificationNumber || 'Registrada') : '',
                patientdamage: !!patientDamage,
                servicerequestnumber: null,
                maintenance_notes: combinedNotes
            };
            Object.assign(localUpdates, defectData);
        }

        try {
            const { data, error: equipError } = await supabase
                .from('equipamentos')
                .update(supabaseUpdates)
                .eq('id', item.id)
                .select();

            if (equipError) {
                console.error("🕵️ ERRO EXATO NA DEVOLUÇÃO DO EQUIPAMENTO:", equipError.message, equipError.details, equipError.hint);
                throw new Error(`Erro: ${equipError.message}`);
            }

            if (!data || data.length === 0) {
                throw new Error('Operação não persistiu no banco');
            }

            // LOG DE MOVIMENTAÇÃO: Registra que o equipamento saiu da enfermaria de origem e retornou aos cuidados da CEIC
            await registrarLogMovimentacao(
                item.id,
                item.location, // Setor assistencial onde estava alocado
                nextLocation,  // Destino (Higienização CEIC ou Engenharia Clínica)
                item.patient_mv,
                collaboratorName,
                hasDefect ? defectDescription : null
            );

            // OCORRÊNCIA DEDICADA: Se retornou com defeito, cria um registro independente em ceic_ocorrencias
            if (hasDefect) {
                try {
                    const nowOccIso = new Date().toISOString();
                    await supabase.from('ceic_ocorrencias').insert([{
                        equipamento_id: String(item.id),
                        tag: normUpper(item.tag),
                        equipment_type: item.type || null,
                        equipment_model: item.model || null,
                        setor_origem: item.location || 'Não informada',
                        defeito_relatado: defectDescription || null,
                        unidade_notificada: Boolean(unitNotified || (notificationNumber && notificationNumber.trim())),
                        numero_notificacao: notificationNumber ? notificationNumber.trim() : null,
                        os_numero: null,
                        dano_paciente: Boolean(patientDamage),
                        status: 'ativa',
                        relatado_em: nowOccIso,
                        relatado_por: collaboratorName || userProfile?.name || userProfile?.login || 'Triagem CEIC',
                        updated_at: nowOccIso
                    }]);
                } catch (occErr) {
                    console.error("Aviso ao gravar ocorrência em ceic_ocorrencias:", occErr);
                }
            }

            // Finaliza qualquer pedido pendente aberto para essa TAG (Prevalência da CEIC no Check-in)
            // Se o setor esqueceu de dar o aceite e a CEIC recolheu e bipou, o sistema força a baixa de tudo que ficou "zumbi"
            const activeRequests = requests.filter(r =>
                ['pickup_requested', 'in_transfer', 'approved', 'delivered', 'waitlisted'].includes(r.status) &&
                splitTagList(r.equipmentTag).includes(normUpper(item.tag))
            );

            if (activeRequests.length > 0) {
                const requestIds = activeRequests.map(r => r.id);
                await supabase
                    .from('pedidos')
                    .update({ status: 'completed', fulfilled_at: new Date().toISOString() })
                    .in('id', requestIds);

                setRequests(prev => prev.map(r => requestIds.includes(r.id) ? { ...r, status: 'completed' } : r));
            }

            setInventory(prev => prev.map(it => (normUpper(it.tag) === cleanTag ? mapEquip({ ...it, ...localUpdates }) : it)));
            setTriageData(null);
            showNotification(hasDefect ? 'error' : 'success', hasDefect ? 'Enviado para Manutenção.' : 'Baixa concluída! Item enviado à Higienização.');
            return true;
        } catch (error) {
            console.error("Erro na atualização Supabase:", error);
            showNotification('error', `Erro no Banco: ${error.message}`);
            return false;
        }
    };

    const handleReleaseItem = async (itemId) => {
        const item = inventory.find(i => i.id === itemId);
        if (!item) return;

        const payloadLiberacao = item.preventiveScheduled
            ? {
                status: 'preventive',
                location: 'Ag. Preventiva',
                specific_location: null,
                preventive_segregated_at: new Date().toISOString()
            }
            : {
                status: 'available',
                location: 'CEIC',
                specific_location: null
            };

        try {
            const { data, error: releaseError } = await supabase
                .from('equipamentos')
                .update(payloadLiberacao)
                .eq('id', itemId)
                .select();

            if (releaseError) {
                console.error("❌ ERRO SUPABASE [HIGIENIZAÇÃO]:", releaseError.message, releaseError.details, releaseError.hint);
                throw new Error(`Operação não persistiu: ${releaseError.message}`);
            }

            if (!data || data.length === 0) {
                throw new Error('Equipamento não encontrado ou não atualizado.');
            }

            if (item.preventiveScheduled) {
                try {
                    await supabase
                        .from('ceic_preventivas')
                        .update({
                            status: 'segregada',
                            segregado_em: new Date().toISOString(),
                            segregado_por: userProfile?.name || userProfile?.login || 'Higienização CEIC',
                            updated_at: new Date().toISOString()
                        })
                        .eq('equipamento_id', String(itemId))
                        .eq('status', 'agendada');
                } catch (prevErr) {
                    console.error('Aviso ao sincronizar segregação em ceic_preventivas:', prevErr);
                }
            }

            setInventory(prev => (prev || []).map(it => it.id === itemId ? mapEquip(data[0]) : it));
            showNotification('success', item.preventiveScheduled ? `Item ${item.tag} segregado automaticamente para preventiva.` : `Equipamento ${item.tag} liberado com sucesso!`);
        } catch (error) {
            showNotification('error', `Falha ao liberar equipamento: ${error.message}`);
            console.error('Release failed:', error);
        }
    };
    const handleReturnFromMaintenance = async (itemId, dataArgs) => {
        try {
            const currentEq = inventory.find(it => String(it.id) === String(itemId));
            const shouldSegregateForPreventive = Boolean(currentEq?.preventiveScheduled);
            const nowIso = new Date().toISOString();

            // 1. Atualiza equipamento (se tiver preventiva agendada, retém automaticamente em Ag. Preventiva)
            const updatePayload = shouldSegregateForPreventive
                ? {
                    status: 'preventive',
                    location: 'Ag. Preventiva',
                    specific_location: null,
                    preventive_segregated_at: nowIso
                }
                : {
                    status: 'available',
                    location: 'CEIC',
                    specific_location: null
                };

            const { data: updatedEqRows, error: updateError } = await supabase
                .from('equipamentos')
                .update(updatePayload)
                .eq('id', itemId)
                .select();

            if (updateError) throw new Error("Erro ao liberar equipamento: " + updateError.message);

            // 2. Tenta salvar o histórico de corretiva, mas não trava o sistema se falhar
            try {
                const { error: logError } = await supabase
                    .from('historico_manutencao')
                    .insert([{
                        equipamento_id: itemId,
                        returner: dataArgs.returner,
                        receiver: dataArgs.receiver,
                        badge: dataArgs.badge,
                        maintenance_notes: dataArgs.notes
                    }]);

                if (logError) console.error("Erro ao salvar histórico (mas equipamento foi liberado):", logError);
            } catch (logErr) {
                console.error("Falha silenciosa ao salvar histórico:", logErr);
            }

            // 2b. Encerra automaticamente a ocorrência ativa em ceic_ocorrencias (preservando todo o histórico individual)
            try {
                await supabase
                    .from('ceic_ocorrencias')
                    .update({
                        status: 'concluida',
                        concluido_em: nowIso,
                        devolvido_por: dataArgs.returner || null,
                        recebido_por: dataArgs.receiver ? `${dataArgs.receiver}${dataArgs.badge ? ` (${dataArgs.badge})` : ''}` : null,
                        observacoes_retorno: dataArgs.notes || null,
                        updated_at: nowIso
                    })
                    .eq('equipamento_id', String(itemId))
                    .eq('status', 'ativa');
            } catch (occCloseErr) {
                console.error("Aviso ao encerrar ocorrência em ceic_ocorrencias:", occCloseErr);
            }

            // 3. Se havia preventiva agendada, sincroniza status em ceic_preventivas para 'segregada'
            if (shouldSegregateForPreventive) {
                try {
                    await supabase
                        .from('ceic_preventivas')
                        .update({
                            status: 'segregada',
                            segregado_em: nowIso,
                            segregado_por: dataArgs.receiver || userProfile?.name || userProfile?.login || 'Retorno Corretiva',
                            updated_at: nowIso
                        })
                        .eq('equipamento_id', String(itemId))
                        .eq('status', 'agendada');
                } catch (prevErr) {
                    console.error("Aviso ao sincronizar preventiva pós-corretiva:", prevErr);
                }
            }

            // Sucesso
            showNotification(
                'success',
                shouldSegregateForPreventive
                    ? 'Retorno registrado! Equipamento retido automaticamente em Ag. Preventiva.'
                    : 'Retorno registrado e equipamento liberado!'
            );
            setInventory(prev => prev.map(it =>
                String(it.id) === String(itemId)
                    ? (updatedEqRows && updatedEqRows[0] ? mapEquip(updatedEqRows[0]) : { ...it, status: updatePayload.status, location: updatePayload.location })
                    : it
            ));

        } catch (error) {
            console.error("Erro crítico na operação de retorno:", error);
            showNotification('error', `Falha ao processar: ${error.message}`);
        }
    };

    const handleSyncEquipmentLocal = (updatedRow) => {
        if (!updatedRow) return;
        const mapped = mapEquip(updatedRow);
        setInventory(prev => (prev || []).map(it => String(it.id) === String(mapped.id) ? mapped : it));
    };

    const persistOccurrenceFields = async (itemId, overrides) => {
        const current = inventory.find(i => String(i.id) === String(itemId));
        const nextNotif = overrides.notificationNumber !== undefined ? overrides.notificationNumber : (current?.notificationNumber || '');
        const nextOs = overrides.serviceRequestNumber !== undefined ? overrides.serviceRequestNumber : (current?.serviceRequestNumber || '');
        const nextDamage = overrides.patientDamage !== undefined ? Boolean(overrides.patientDamage) : Boolean(current?.patientDamage);
        const nextDefect = current?.defectDescription || '';

        const updatedNotes = buildMaintenanceNotes({
            defectDescription: nextDefect,
            notificationNumber: nextNotif,
            serviceRequestNumber: nextOs,
            patientDamage: nextDamage
        });

        const { data, error } = await supabase
            .from('equipamentos')
            .update({ maintenance_notes: updatedNotes })
            .eq('id', itemId)
            .select();

        if (error || !data || data.length === 0) {
            throw new Error(error?.message || 'Operação não persistiu no banco');
        }

        const mapped = mapEquip({
            ...data[0],
            maintenance_notes: updatedNotes,
            previousLocation: current?.previousLocation || data[0].previous_location || data[0].previousLocation,
            returnDate: current?.returnDate || data[0].return_date || data[0].returnDate
        });
        setInventory(prev => prev.map(i => String(i.id) === String(itemId) ? mapped : i));
        return mapped;
    };

    const handleUpdateNotification = async (itemId, notificationNumber) => {
        try {
            await persistOccurrenceFields(itemId, { notificationNumber: String(notificationNumber || '').trim() });
        } catch (error) {
            console.error("Erro handleUpdateNotification:", error);
            showNotification('error', `Erro ao salvar notificação: ${error.message}`);
            throw error;
        }
    };

    const handleUpdateServiceRequest = async (itemId, reqNumber) => {
        try {
            const cleanOs = String(reqNumber || '').trim();
            await persistOccurrenceFields(itemId, { serviceRequestNumber: cleanOs });
            try {
                await supabase
                    .from('ceic_ocorrencias')
                    .update({
                        os_numero: cleanOs || null,
                        updated_at: new Date().toISOString()
                    })
                    .eq('equipamento_id', String(itemId))
                    .eq('status', 'ativa');
            } catch (syncErr) {
                console.error("Aviso ao sincronizar OS em ceic_ocorrencias:", syncErr);
            }
        } catch (error) {
            console.error("Erro handleUpdateServiceRequest:", error);
            showNotification('error', `Erro ao salvar requisição (OS): ${error.message}`);
            throw error;
        }
    };

    const handleUpdatePatientDamage = async (itemId, hasDamage) => {
        try {
            await persistOccurrenceFields(itemId, { patientDamage: Boolean(hasDamage) });
        } catch (error) {
            console.error("Erro handleUpdatePatientDamage:", error);
            showNotification('error', `Erro ao atualizar dano ao paciente: ${error.message}`);
            throw error;
        }
    };

    const handleRequestPickup = async ({ equipmentTag, collaboratorName, collaboratorBadge, hasIssue, issueDescription }) => {
        try {
            const item = inventory.find(i => normUpper(i.tag) === normUpper(equipmentTag));
            if (!item) {
                showNotification('error', 'Equipamento não encontrado.');
                return;
            }

            const newReq = {
                status: 'pickup_requested',
                kind: 'recolhimento',
                equipment_tag: item.tag,
                equipment_type: item.type,

                // 1. INVERSÃO DE PRIORIDADE: O local atual do equipamento manda!
                sector: item.location || userProfile?.sector || 'CEIC',

                // 2. O QUE FOI DIGITADO NO MODAL MANDA MAIS QUE O LOGIN
                requester_name: collaboratorName || userProfile?.name || 'Não Informado',
                requester_badge: collaboratorBadge || userProfile?.login || '',
                extension: userProfile?.senha || '',

                accessories: null,
                patient_name: item.patientName || item.patient_name || null,
                patient_mv: item.patient_mv || null,
                patient_bed: item.specificLocation ? String(item.specificLocation) : null,
                problem_reported: hasIssue === 'Sim',
                problem_description: issueDescription ? String(issueDescription) : null
            };

            const { data, error } = await supabase.from('pedidos').insert([newReq]).select();
            if (error || !data || data.length === 0) {
                throw new Error('Operação não persistiu no banco de pedidos');
            }

            // Atualiza a tabela equipamentos com status de devolução
            const { error: eqError } = await supabase.from('equipamentos')
                .update({ status: 'pickup_requested' })
                .eq('tag', item.tag);

            if (eqError) {
                throw new Error('Erro ao atualizar status do equipamento para devolução.');
            }

            // Atualiza inventário local
            setInventory(prev => prev.map(eq => normUpper(eq.tag) === normUpper(item.tag) ? { ...eq, status: 'pickup_requested' } : eq));

            if (data && data[0]) {
                setRequests(prev => [mapPedido(data[0]), ...prev]);
            }

            showNotification('success', 'Solicitação de retirada enviada.');

        } catch (error) {
            console.error('Erro em handleRequestPickup:', error);
            showNotification('error', `Erro ao solicitar retirada: ${error.message}`);
        }
    };

    const handleTransferEquipment = async ({ equipmentTag, destination, destinationBed, collaboratorName, collaboratorBadge, transferPatientName, transferPatientMV }) => {
        const tagsToTransfer = equipmentTag.split(',').map(t => t.trim()).filter(Boolean);
        const primaryTag = tagsToTransfer[0];
        const item = inventory.find(i => normUpper(i.tag) === normUpper(primaryTag));
        if (!item) return;

        // Garante que apenas a sigla limpa seja salva e processada em todo o fluxo
        destination = destination ? destination.trim().split(' ')[0] : '';
        const isSameSector = normUpper(destination) === normUpper(item.location);

        try {
            const updatePayload = {
                transfer_to_bed: destinationBed || null
            };

            if (transferPatientMV && transferPatientName) {
                updatePayload.patient_mv = transferPatientMV;
                updatePayload.patient_name = transferPatientName;
            }

            if (isSameSector) {
                updatePayload.transfer_status = null;
                updatePayload.transfer_to = null;
                updatePayload.location = destination; // technically already there, but ensures consistency
            } else {
                updatePayload.transfer_status = 'in_transit';
                updatePayload.transfer_to = destination;
            }

            // BLINDAGEM: Atualiza equipamentos
            const { data: eqData, error: eqError } = await supabase
                .from('equipamentos')
                .update(updatePayload)
                .in('tag', tagsToTransfer)
                .select();

            if (eqError || !eqData || eqData.length === 0) {
                throw new Error('Operação não persistiu no banco de equipamentos');
            }

            // Tenta atualizar o pedido ativo para manter histórico coerente
            const activeReq = requests.find(r => normUpper(r.equipmentTag).includes(normUpper(primaryTag)) && (r.status === 'delivered' || r.status === 'aprovado' || r.status === 'approved'));
            if (activeReq) {
                const reqUpdate = {
                    patient_bed: destinationBed || null,
                };
                if (!isSameSector) {
                    reqUpdate.status = 'in_transfer';
                    reqUpdate.transfer_to = destination;
                }
                if (transferPatientMV && transferPatientName) {
                    reqUpdate.patient_mv = transferPatientMV;
                    reqUpdate.patient_name = transferPatientName;
                }
                reqUpdate.fulfilled_at = new Date().toISOString();

                await supabase
                    .from('pedidos')
                    .update(reqUpdate)
                    .eq('id', activeReq.id);
            }

            // Atualiza inventário local
            setInventory(prev => prev.map(eq => {
                if (tagsToTransfer.some(t => normUpper(t) === normUpper(eq.tag))) {
                    return { ...eq, transferStatus: 'in_transit', transferTo: destination, transferToBed: destinationBed };
                }
                return eq;
            }));

            if (activeReq) {
                setRequests(prev => prev.map(r => r.id === activeReq.id ? { ...r, status: 'in_transfer', transfer_to: destination } : r));
            }

            showNotification('success', `Transferência de ${equipmentTag} para ${destination} iniciada.`);
        } catch (error) {
            console.error('Erro ao iniciar remanejamento:', error);
            showNotification('error', `Erro ao iniciar remanejamento: ${error.message}`);
        }
    };

    const handleConfirmTransfer = async (itemOrReq, optPedido, receiverData = {}) => {
        try {
            let tagsToConfirm = [];
            let pedidoId = null;
            let pedidoObj = null;

            if (itemOrReq && itemOrReq.id && itemOrReq.equipmentTag) {
                // called from MyRequestsView with (req)
                tagsToConfirm = splitTagList(itemOrReq.equipmentTag);
                pedidoId = itemOrReq.id;
                pedidoObj = itemOrReq;
            } else if (itemOrReq && itemOrReq.tag) {
                // called from MyAreaEquipmentView with (item, pedido)
                tagsToConfirm = splitTagList(itemOrReq.tag);
                pedidoId = optPedido?.id;
                pedidoObj = optPedido;
            } else {
                throw new Error("Parâmetros inválidos para confirmação.");
            }

            // Descobre o destino, leito e paciente atualizados informados na transferência/remanejamento
            const eqToUpdate = inventory.find(i => tagsToConfirm.includes(normUpper(i.tag)));
            const destLocation = eqToUpdate?.transferTo || pedidoObj?.transfer_to || userProfile?.login || userProfile?.sector;
            const incomingBed = eqToUpdate?.transferToBed || pedidoObj?.patientBed || pedidoObj?.patient_bed || null;

            const rawPedidoPatientName = pedidoObj?.patientName && pedidoObj.patientName !== 'Não Informado'
                ? pedidoObj.patientName
                : (pedidoObj?.patient_name || null);
            const rawPedidoPatientMv = pedidoObj?.patient_mv && pedidoObj.patient_mv !== '000000'
                ? pedidoObj.patient_mv
                : null;
            const updatedPatientName = rawPedidoPatientName ?? eqToUpdate?.patientName ?? null;
            const updatedPatientMv = rawPedidoPatientMv ?? eqToUpdate?.patient_mv ?? null;
            const nowIso = new Date().toISOString();

            // 1. Atualiza o Equipamento (Payload Limpo e Sanitizado):
            const payloadAtualizacao = {
                location: destLocation,       // Atualiza para o setor destino
                transfer_status: null,        // Limpa usando null nativo
                transfer_to: null,            // Limpa usando null nativo
                transfer_to_bed: null,
                specific_location: incomingBed, // ATUALIZA O LEITO NO EQUIPAMENTO!
                patient_name: updatedPatientName,
                patient_mv: updatedPatientMv,
                received_by_sector: true,
                status: 'allocated',
                in_use_since: nowIso
            };

            const { error: equipError } = await supabase.from('equipamentos')
                .update(payloadAtualizacao)
                .in('tag', tagsToConfirm);

            if (equipError) {
                console.error("❌ ERRO DETALHADO DO SUPABASE 400:", {
                    mensagem: equipError.message,
                    detalhes: equipError.details,
                    dica: equipError.hint
                });
                throw equipError;
            }

            // Registrar rastreabilidade do recebedor
            for (const tag of tagsToConfirm) {
                const eq = inventory.find(i => normUpper(i.tag) === normUpper(tag));
                if (eq) {
                    await registrarLogMovimentacao(
                        eq.id,
                        eq.location || 'Em Trânsito',
                        destLocation,
                        updatedPatientMv,
                        receiverData.name ? `${receiverData.name} (Mat: ${receiverData.badge})` : null,
                        `Equipamento Recebido${updatedPatientName ? ` | Paciente: ${updatedPatientName}` : ''}${incomingBed ? ` | Leito/Sala: ${incomingBed}` : ''}`
                    );
                }
            }

            // 2. Atualiza o Pedido (se houver pedido ativo):
            let pedidoAtualizado = null;
            if (pedidoId) {
                const { data, error } = await supabase.from('pedidos').update({
                    status: 'delivered', // Volta ao status de entregue/normal
                    sector: destLocation, // A posse do pedido passa para o novo setor
                    transfer_to: null,
                    fulfilled_at: nowIso
                }).eq('id', pedidoId).select();
                if (error) throw error;
                if (data && data[0]) pedidoAtualizado = data[0];
            }

            // Atualiza estado local
            setInventory(prev => prev.map(eq =>
                tagsToConfirm.includes(normUpper(eq.tag)) ? {
                    ...eq,
                    location: destLocation,
                    transferStatus: null,
                    transferTo: null,
                    transferToBed: null,
                    specificLocation: incomingBed,
                    patientName: updatedPatientName || '',
                    patient_mv: updatedPatientMv || '',
                    receivedBySector: true,
                    status: 'allocated',
                    in_use_since: nowIso
                } : eq
            ));

            if (pedidoAtualizado) {
                setRequests(prev => prev.map(r => r.id === pedidoId ? mapPedido(pedidoAtualizado) : r));
            }

            showNotification('success', 'Recebimento do equipamento confirmado.');
        } catch (error) {
            showNotification('error', `Erro ao confirmar recebimento: ${error.message}`);
        }
    };

    const handleResolveTransfer = async ({ equipmentTag, action, collaboratorName, collaboratorBadge }) => {
        const item = inventory.find(i => normUpper(i.tag) === normUpper(equipmentTag));
        if (!item) return;

        let updates;
        if (action === 'accept') {
            updates = {
                location: item.transferTo, specificLocation: item.transferToBed || null,
                transferStatus: null, transferTo: null, transferToBed: null, transferBy: null,
                transferRejected: false, receivedBySector: true
            };
        } else {
            updates = {
                transferStatus: null, transferTo: null, transferToBed: null, transferBy: null,
                transferRejected: true
            };
        }

        try {
            const { data, error } = await supabase
                .from('equipamentos')
                .update(updates)
                .eq('id', item.id)
                .select();

            if (error || !data || data.length === 0) {
                throw new Error('Operação não persistiu no banco');
            }
            showNotification(action === 'accept' ? 'success' : 'error', action === 'accept' ? 'Equipamento aceito com sucesso.' : 'Remanejamento recusado. O equipamento permanecerá na origem.');
        } catch (error) {
            showNotification('error', `Erro ao resolver remanejamento: ${error.message}`);
        }
    };

    const handleConfirmReceipt = async ({ equipmentTag, collaboratorName, collaboratorBadge }) => {
        try {
            const item = inventory.find(i => normUpper(i.tag) === normUpper(equipmentTag));
            if (!item) return false;

            const destinationSector = item.transferTo || userProfile?.sector || item.location;
            const updates = {
                received_by_sector: true,
                transfer_status: null,
                transfer_to: null,
                transfer_to_bed: null,
                location: destinationSector,
                status: 'allocated',
                in_use_since: new Date().toISOString()
            };

            const { data, error } = await supabase
                .from('equipamentos')
                .update(updates)
                .eq('id', item.id)
                .select();

            if (error || !data || data.length === 0) {
                throw new Error('Operação não persistiu no banco');
            }

            showNotification('success', 'Recebimento confirmado! Equipamento alocado com sucesso.');

            // Registrar rastreabilidade do recebedor
            await registrarLogMovimentacao(
                item.id,
                'Em Trânsito',
                destinationSector,
                null,
                `${collaboratorName} (Mat: ${collaboratorBadge})`,
                'Equipamento Recebido via Remanejamento'
            );

            const requestToComplete = requests.find(r =>
                ['approved', 'in_transfer'].includes(r.status) && splitTagList(r.equipmentTag).includes(normUpper(equipmentTag))
            );
            if (requestToComplete) {
                const { data: reqData, error: reqError } = await supabase
                    .from('pedidos')
                    .update({ status: 'completed', fulfilled_at: new Date().toISOString() })
                    .eq('id', requestToComplete.id)
                    .select();
                if (reqError || !reqData || reqData.length === 0) {
                    throw new Error('Operação não persistiu no banco (pedidos)');
                }
            }
            return true;

        } catch (error) {
            console.error('Erro ao confirmar recebimento:', error);
            showNotification('error', `Erro ao confirmar recebimento: ${error.message}`);
            return false;
        }
    };

    const handleRemanejamento = async ({
        tag,
        pairedTags = [],
        destination,
        destinationBed,
        changePatient = false,
        patient_mv,
        patientName,
        originalPatientName = '',
        originalPatientMv = '',
        collaboratorName,
        collaboratorBadge
    }) => {
        const allTags = Array.from(new Set([tag, ...(pairedTags || [])].map(normUpper).filter(Boolean)));
        if (allTags.length === 0) return false;

        const primaryItem = inventory.find(i => normUpper(i.tag) === allTags[0]);
        if (!primaryItem) {
            showNotification('error', `Equipamento ${tag} não encontrado no inventário.`);
            return false;
        }

        const itemsToMove = inventory.filter(i => allTags.includes(normUpper(i.tag)));
        const dbTags = itemsToMove.map(i => i.tag);

        // Garante que apenas a sigla limpa seja salva e processada em todo o fluxo
        const destinationCode = destination ? destination.trim().split(' ')[0] : '';
        if (!destinationCode) {
            showNotification('error', 'Informe o setor de destino.');
            return false;
        }

        const originSector = primaryItem.location || 'CEIC';
        const finalPatientName = (patientName || '').trim() || originalPatientName || null;
        const finalPatientMv = (patient_mv || '').trim() || originalPatientMv || null;
        const finalBed = (destinationBed || '').trim() || null;
        const nowIso = new Date().toISOString();

        try {
            // 1. Atualiza equipamentos em trânsito (sem alterar location nem paciente definitivo até o aceite do setor destino)
            const { data: eqData, error: eqError } = await supabase
                .from('equipamentos')
                .update({
                    transfer_status: 'in_transit',
                    transfer_to: destinationCode,
                    transfer_to_bed: finalBed
                })
                .in('tag', dbTags)
                .select();

            if (eqError || !eqData || eqData.length === 0) {
                throw new Error(eqError?.message || 'Operação não persistiu no banco de equipamentos');
            }

            // 2. Cria pedido de remanejamento para aparecer na aba "Meus Pedidos" do setor destino aguardando recebimento
            const remanejamentoNotes = [
                `Remanejamento: ${originSector} → ${destinationCode}`,
                changePatient
                    ? `Paciente alterado (Anterior: ${originalPatientName || 'N/D'} | MV: ${originalPatientMv || 'N/D'})`
                    : 'Mesmo paciente mantido',
                `Movimentado por: ${collaboratorName} (Mat: ${collaboratorBadge})`
            ];

            const newRemanejamentoPedido = {
                status: 'in_transfer',
                kind: 'remanejamento',
                equipment_type: primaryItem.type || primaryItem.model || 'EQUIPAMENTO',
                equipment_tag: dbTags.join(', '),
                sector: originSector,
                transfer_to: destinationCode,
                patient_name: finalPatientName,
                patient_mv: finalPatientMv,
                patient_bed: finalBed,
                requester_name: collaboratorName,
                requester_badge: collaboratorBadge,
                accessories: remanejamentoNotes,
                is_urgent: false,
                fulfilled_at: nowIso
            };

            const { data: reqData, error: reqError } = await supabase
                .from('pedidos')
                .insert([newRemanejamentoPedido])
                .select()
                .single();

            if (reqError || !reqData) {
                throw new Error(reqError?.message || 'Falha ao registrar pedido de recebimento para o setor destino');
            }

            await registrarLogPedido(reqData.id, null, 'in_transfer');

            // 3. Registra log de movimentação para rastreabilidade completa
            const obsLog = `Remanejamento (${originSector} → ${destinationCode})${finalBed ? ` | Leito/Sala: ${finalBed}` : ''}${changePatient ? ` | Novo paciente: ${finalPatientName || 'N/D'}` : ' | Mesmo paciente'}`;
            for (const eq of itemsToMove) {
                await registrarLogMovimentacao(
                    eq.id,
                    eq.location || originSector,
                    destinationCode,
                    finalPatientMv,
                    `${collaboratorName} (Mat: ${collaboratorBadge})`,
                    obsLog
                );
            }

            // 4. Atualiza estado local imediatamente
            setInventory(prev => prev.map(eq =>
                allTags.includes(normUpper(eq.tag))
                    ? { ...eq, transferStatus: 'in_transit', transferTo: destinationCode, transferToBed: finalBed }
                    : eq
            ));

            const mappedPedido = mapPedido(reqData);
            setRequests(prev => {
                if (prev.some(r => r.id === mappedPedido.id)) return prev;
                return [mappedPedido, ...prev];
            });

            showNotification(
                'success',
                `Remanejamento de ${dbTags.join(', ')} para ${destinationCode} enviado! Aguardando confirmação de recebimento em Meus Pedidos.`
            );
            return true;
        } catch (error) {
            console.error('Erro em handleRemanejamento:', error);
            showNotification('error', `Erro ao iniciar remanejamento: ${error.message}`);
            return false;
        }
    };

    const handleNavClick = (id) => {
        setCurrentView(id);
        setIsMobileMenuOpen(false);
    };

    const mySectorPendingRequests = useMemo(() => {
        const isSupervisor09B2 = String(userProfile?.login || '').trim().toUpperCase() === '09B2';
        const blocos = ['CC_BLOCO1', 'CC_BLOCO2', 'CC_BLOCO3', 'CC_BLOCO4'];

        return requests.filter(p => {
            const isActive = ['pending', 'acknowledged', 'preparing', 'in_transit', 'waitlisted', 'in_transfer', 'pickup_requested'].includes(p.status);
            if (!isActive) return false;

            if (isSupervisor09B2) {
                return blocos.some(b =>
                    sameText(p.sector, b) ||
                    (p.sector && normUpper(p.sector).startsWith(b + ' - ')) ||
                    sameText(p.transfer_to, b)
                );
            }

            return (
                sameText(p.sector, userProfile?.login) ||
                (p.sector && normUpper(p.sector).startsWith(normUpper(userProfile?.login) + ' - ')) ||
                sameText(p.requesterBadge, userProfile?.login) ||
                sameText(p.transfer_to, userProfile?.login)
            );
        });
    }, [requests, userProfile]);

    const prevMyRequestsRef = useRef([]);
    useEffect(() => {
        const p = String(userProfile?.role || userProfile?.perfil || '').toUpperCase();
        if (p === 'ASSISTENCIAL') {
            const currentReqs = mySectorPendingRequests;
            const prevReqs = prevMyRequestsRef.current;

            if (prevReqs.length > 0 && "Notification" in window && Notification.permission === "granted") {
                currentReqs.forEach(req => {
                    const prevReq = prevReqs.find(p => p.id === req.id);
                    if (prevReq && prevReq.status !== req.status) {
                        let statusText = "Atualizado";
                        if (req.status === 'in_transfer') statusText = "Em Transferência";
                        if (req.status === 'pickup_requested') statusText = "Devolução Solicitada";
                        if (req.status === 'approved') statusText = "Aprovado (Em Curso)";
                        if (req.status === 'waitlisted') statusText = "Fila de Espera";
                        if (req.status === 'completed') statusText = "Finalizado";

                        try {
                            new Notification(`CEIC: Status Atualizado`, {
                                body: `O pedido de ${req.equipmentType} mudou para: ${statusText}`,
                                icon: logoCeic
                            });
                        } catch (e) {
                            if (DEBUG_LOGS) console.log("Erro ao emitir Notification", e);
                        }
                    }
                });
            }
            prevMyRequestsRef.current = currentReqs;
        }
    }, [mySectorPendingRequests, userProfile]);

    if (isLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-white to-blue-50/70">
                <div className="flex flex-col items-center gap-5 px-6">
                    <img
                        src={logoCeic}
                        alt="Logo CEIC"
                        className="w-40 sm:w-48 h-auto object-contain animate-pulse drop-shadow-sm"
                    />
                    <div className="w-44 h-1.5 bg-blue-100 rounded-full overflow-hidden">
                        <div className="h-full w-1/2 bg-[#005a9c] rounded-full animate-[ceicBar_1.2s_ease-in-out_infinite]" />
                    </div>
                    <p className="text-slate-500 text-sm font-medium tracking-wide">
                        Carregando dados do sistema...
                    </p>
                </div>
            </div>
        );
    }

    if (!userProfile) {
        return <LoginScreen onLogin={handleLogin} showNotification={showNotification} />;
    }

    return (
        <div className="min-h-screen bg-gray-50 font-sans text-base w-full overflow-x-hidden print:overflow-visible flex flex-col print:block print:bg-white">
            {notification && (
                <div data-testid={notification.type === 'success' ? "request-success-message" : "notification-message"} className={`fixed top-4 md:top-8 left-1/2 transform -translate-x-1/2 z-[100] px-4
                                    py-3 md:px-8 md:py-5 rounded-2xl shadow-[0_10px_40px_rgba(0,0,0,0.3)] flex
                                    items-center justify-between w-[90%] max-w-md md:w-auto md:min-w-[350px]
                                    animate-fade-in border-2 ${notification.type === 'error'
                        ? 'bg-red-600 border-red-400 ring-4 ring-red-600/30'
                        : 'bg-green-600 border-green-400 ring-4 ring-green-600/30'}`}>
                    <div className="flex items-center text-white min-w-0 flex-1 mr-2">
                        {notification.type === 'error' ?
                            <AlertCircle className="mr-3 md:mr-4 flex-shrink-0" size={24} /> :
                            <CheckCircle className="mr-3 md:mr-4 flex-shrink-0" size={24} />}
                        <span
                            className="font-bold text-sm md:text-base shadow-sm break-words whitespace-normal leading-snug">{notification.message}</span>
                    </div>
                    <button onClick={() => setNotification(null)} className="ml-4 text-white/80 hover:text-white transition-colors bg-black/10 hover:bg-black/20 p-1.5 rounded-full flex-shrink-0">
                        <X size={18} />
                    </button>
                </div>
            )}

            <header
                className="md:hidden bg-white border-b border-gray-200 p-4 sticky top-0 z-40 flex justify-between items-center shadow-sm print:hidden">
                <div className="flex items-center gap-2">
                    <img src={logoCeic} alt="Logo CEIC" className="h-10 w-auto object-contain" />
                </div>
                <button onClick={() => setIsMobileMenuOpen(true)} className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">
                    <Menu size={24} />
                </button>
            </header>

            {isMobileMenuOpen && (
                <div className="fixed inset-0 bg-black/50 z-40 md:hidden animate-fade-in" onClick={() =>
                    setIsMobileMenuOpen(false)} />
            )}

            <aside className={`fixed inset-y-0 left-0 bg-white border-r border-gray-200 
                                        z-50 flex flex-col transform transition-all duration-300 ease-in-out
                                        md:translate-x-0 ${isMobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'}
                                        ${isSidebarCollapsed ? 'w-20' : 'w-64'} print:hidden`}>
                <div className="p-6 border-b border-gray-100 flex justify-between items-center relative">
                    <div className={`transition-all duration-300 ${isSidebarCollapsed ? 'opacity-0 w-0 overflow-hidden' : 'opacity-100 w-auto'}`}>
                        {/* LOGO NO CABEÇALHO DO SISTEMA */}
                        <div className="flex flex-col items-start justify-center">
                            <img
                                src={logoCeic}
                                alt="Logo CEIC"
                                className="h-16 w-auto object-contain"
                            />
                        </div>
                        <p
                            className="text-xs text-gray-400 mt-1 uppercase tracking-wider font-bold">
                            {userProfile.role}</p>

                        {userProfile && (
                            <div className="mt-3 pt-3 border-t border-gray-100">
                                <p className="text-sm font-bold text-blue-800">
                                    {userProfile.login}
                                </p>
                                <p className="text-xs font-medium text-gray-600 truncate" title={userProfile.nome || userProfile.name}>
                                    {userProfile.nome || userProfile.name}
                                </p>
                            </div>
                        )}
                    </div>

                    <button className="hidden md:flex absolute -right-4 top-6 bg-white border border-gray-200 shadow-sm p-1.5 rounded-full text-gray-500 hover:text-blue-600 transition-colors z-50"
                        onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                        title={isSidebarCollapsed ? "Expandir menu" : "Recolher menu"}>
                        {isSidebarCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
                    </button>

                    <button className={`md:hidden p-2 text-gray-400 hover:bg-gray-100 rounded-lg ${isSidebarCollapsed ? 'ml-0' : 'ml-auto'}`}
                        onClick={() => setIsMobileMenuOpen(false)}>
                        <X size={20} />
                    </button>
                </div>

                <nav className="flex-1 p-4 overflow-y-auto space-y-4 overflow-x-hidden">
                    {(() => {
                        const allowedItems = SIDEBAR_ITEMS.filter(item =>
                            item.roles.includes(userProfile.role) && !(item.id === 'nova_solicitacao' && String(userProfile.login).toUpperCase() === '09B2')
                        );

                        const grouped = allowedItems.reduce((acc, item) => {
                            const g = item.group || 'Outros';
                            if (!acc[g]) acc[g] = [];
                            acc[g].push(item);
                            return acc;
                        }, {});

                        let order = ['Gerencial', 'Gestão', 'Operacional', 'Assistencial', 'Sistema e Suporte', 'Outros'];
                        if (String(userProfile.role).toUpperCase() === 'OPERACIONAL') {
                            order = ['Operacional', 'Gestão', 'Gerencial', 'Assistencial', 'Sistema e Suporte', 'Outros'];
                        }
                        const groupsToRender = Object.keys(grouped).sort((a, b) => order.indexOf(a) - order.indexOf(b));

                        const groupIcons = {
                            'Gerencial': Briefcase,
                            'Operacional': PackageOpen,
                            'Assistencial': Activity,
                            'Sistema e Suporte': Settings,
                            'Outros': List
                        };

                        return groupsToRender.map((groupName, index) => {
                            const isExpanded = expandedSidebarGroups[groupName] === true; // Default to collapsed
                            const GroupIcon = groupIcons[groupName] || List;

                            return (
                                <div key={groupName} className={`flex flex-col space-y-1 ${index > 0 && isSidebarCollapsed ? 'pt-4 border-t border-gray-100' : ''}`}>
                                    <button
                                        onClick={() => toggleSidebarGroup(groupName)}
                                        title={isSidebarCollapsed ? groupName : undefined}
                                        className={`flex items-center transition-colors focus:outline-none w-full
                                                    ${isSidebarCollapsed
                                                ? 'justify-center p-3 rounded-xl hover:bg-gray-100'
                                                : 'px-3 py-1.5 justify-between text-[11px] font-bold text-gray-400 uppercase tracking-widest hover:text-gray-600'}`}
                                    >
                                        {isSidebarCollapsed ? (
                                            <GroupIcon size={24} className={isExpanded ? 'text-blue-600' : 'text-gray-400'} />
                                        ) : (
                                            <>
                                                <span>{groupName}</span>
                                                {isExpanded ? <ChevronDown size={14} className="opacity-60" /> : <ChevronRight size={14} className="opacity-60" />}
                                            </>
                                        )}
                                    </button>
                                    <div className={`flex-col space-y-1 overflow-hidden transition-all duration-300 ease-in-out ${isExpanded ? 'flex max-h-[1000px] opacity-100' : 'max-h-0 opacity-0'}`}>
                                        {grouped[groupName].map(item => {
                                            const IconComponent = item.icon;
                                            const isActiveItem = currentView === item.id || (item.id === 'admin_preventiva' && currentView === 'reparo');
                                            return (
                                                <button key={item.id} data-testid={item.testId} onClick={() => handleNavClick(item.id)}
                                                    title={isSidebarCollapsed ? item.label : undefined}
                                                    className={`flex items-center p-3 rounded-xl transition-all
                                                                duration-200 group ${isActiveItem ? 'bg-blue-600 text-white shadow-md' : 'text-gray-600 hover:bg-blue-50 hover:text-blue-600'}
                                                                ${isSidebarCollapsed ? 'justify-center w-full' : 'w-full'}`}>
                                                    <IconComponent size={22} className={`shrink-0 ${isActiveItem ? '' : 'opacity-70 group-hover:opacity-100'}`} />
                                                    <span className={`font-medium whitespace-nowrap transition-all duration-300 ${isSidebarCollapsed ? 'w-0 opacity-0 ml-0 overflow-hidden' : 'w-auto opacity-100 ml-3'}`}>{item.label}</span>
                                                </button>
                                            )
                                        })}
                                    </div>
                                </div>
                            );
                        });
                    })()}
                </nav>

                <div className="p-4 border-t border-gray-100 overflow-hidden">
                    <button data-testid="logout-button" onClick={handleLogout}
                        title={isSidebarCollapsed ? "Sair" : undefined}
                        className={`flex items-center p-3 text-red-500 hover:bg-red-50 rounded-xl transition-colors
                            ${isSidebarCollapsed ? 'justify-center w-full' : 'w-full'}`}>
                        <LogOut size={20} className={`shrink-0 ${isSidebarCollapsed ? '' : 'mr-3'}`} />
                        <span className={`transition-all duration-300 whitespace-nowrap ${isSidebarCollapsed ? 'w-0 opacity-0 overflow-hidden' : 'w-auto opacity-100'}`}>Sair</span>
                    </button>
                </div>
            </aside >

            <main
                className={`transition-all duration-300 ease-in-out p-4 sm:p-6 md:p-8 min-h-[calc(100vh-64px)] md:min-h-screen flex-1 min-w-0 w-full md:w-auto overflow-x-hidden ${isSidebarCollapsed ? 'md:ml-20' : 'md:ml-64'} print:m-0 print:p-0 print:w-full print:block print:max-w-none`}>
                <Suspense fallback={
                    <div className="flex flex-col items-center justify-center py-24 gap-4 animate-fade-in">
                        <img
                            src={logoCeic}
                            alt="Logo CEIC"
                            className="w-28 h-auto object-contain animate-pulse opacity-90"
                        />
                        <div className="w-32 h-1 bg-blue-100 rounded-full overflow-hidden">
                            <div className="h-full w-1/2 bg-[#005a9c] rounded-full animate-[ceicBar_1.2s_ease-in-out_infinite]" />
                        </div>
                        <span className="text-slate-500 text-sm font-medium">Carregando tela...</span>
                    </div>
                }>
                {currentView === 'admin_dashboard' &&
                    <AdminDashboard inventory={inventory} requests={requests} />}
                {currentView === 'admin_indicadores' &&
                    <AdminIndicators inventory={inventory} requests={requests} />}
                {currentView === 'admin_frota' &&
                    <AdminFleetCRUD inventory={inventory} unidades={unidades} onAdd={handleAddEquipment}
                        onEdit={handleEditEquipment} onDelete={handleDeleteEquipment}
                        showNotification={showNotification} onReturnByTag={handleReturnByTag} />}
                {currentView === 'admin_ocorrencias' &&
                    <AdminOcorrencias
                        inventory={inventory}
                        userProfile={userProfile}
                        onUpdateNotification={handleUpdateNotification}
                        onUpdateServiceRequest={handleUpdateServiceRequest}
                        onUpdatePatientDamage={handleUpdatePatientDamage}
                        showNotification={showNotification}
                    />}
                {(currentView === 'admin_preventiva' || currentView === 'reparo') &&
                    <EngenhariaClinicaView
                        inventory={inventory}
                        userProfile={userProfile}
                        showNotification={showNotification}
                        onSyncEquipment={handleSyncEquipmentLocal}
                        onReturnFromMaintenance={handleReturnFromMaintenance}
                        onUpdateServiceRequest={handleUpdateServiceRequest}
                        initialSection={currentView === 'reparo' ? 'corretiva' : 'preventiva'}
                    />}
                {currentView === 'gestao_plantao' && <ShiftHandoverView
                    inventory={inventory} requests={requests}
                />}
                {currentView === 'admin_remanejamento' &&
                    <AdminRemanejamento inventory={inventory} requests={requests} onRemanejamento={handleRemanejamento}
                        showNotification={showNotification} unidades={unidades} />}
                {currentView === 'admin_entrega_ativa' && <AdminEntregaWrapper
                    onCreateRequest={handleCreateRequest} showNotification={showNotification}
                    onBack={() => setCurrentView('admin_dashboard')} adminProfile={userProfile} equipmentCatalog={equipmentCatalog} ventilatoryCatalog={ventilatoryCatalog} generalCatalog={generalCatalog} fullCatalog={fullCatalog}
                    inventory={inventory} unidades={unidades} onDirectDelivery={handleDirectDelivery}
                />}

                {currentView === 'dashboard' &&
                    <OperatorDashboard requests={requests} inventory={inventory}
                        onViewChange={setCurrentView} onFulfill={handleFulfillRequest}
                        showNotification={showNotification}
                        onProcessPickup={handleProcessPickup}
                        onCancelRequest={handleCancelRequest}
                        onNotifyRequester={handleNotifyRequester}
                        onClaimPickup={handleClaimPickup}
                        soundEnabled={soundEnabled} setSoundEnabled={setSoundEnabled} />}
                {currentView === 'triagem' &&
                    <ReturnView inventory={inventory} onReturnByTag={handleReturnByTag}
                        showNotification={showNotification} initialData={triageData} />}
                {currentView === 'manutencao' &&
                    <CleaningView inventory={inventory} onRelease={handleReleaseItem} />}
                {currentView === 'estoque' &&
                    <InventoryViewV2 inventory={inventory} />}
                {currentView === 'inventario_rapido' && <QuickInventoryView inventory={inventory} showNotification={showNotification} userProfile={userProfile} />}

                {currentView === 'nova_solicitacao' && <NewRequestForm
                    onCreateRequest={handleCreateRequest}
                    showNotification={showNotification} sectorSelo={userProfile.sector} userProfile={userProfile}
                    onBack={() => setCurrentView('meus_pedidos')} equipmentCatalog={equipmentCatalog} ventilatoryCatalog={ventilatoryCatalog} generalCatalog={generalCatalog} fullCatalog={fullCatalog} />}
                {currentView === 'meus_pedidos' && <MyRequestsView
                    requests={mySectorPendingRequests} sector={userProfile.sector}
                    inventory={inventory} userProfile={userProfile}
                    onBack={() => setCurrentView('nova_solicitacao')}
                    onCancel={handleCancelRequest}
                    onWaitlist={handleWaitlistRequester}
                    onConfirmTransfer={handleConfirmTransfer}
                    showNotification={showNotification} />}
                {currentView === 'equipamentos_area' && (
                    <MyAreaEquipmentView inventory={inventory}
                        sector={userProfile.sector}
                        userProfile={userProfile}
                        requests={requests}
                        onRequestPickup={handleRequestPickup}
                        onTransferEquipment={handleTransferEquipment}
                        onConfirmTransfer={handleConfirmTransfer}
                        onConfirmReceipt={handleConfirmReceipt}
                        showNotification={showNotification} onBack={() =>
                            setCurrentView('meus_pedidos')}
                    />
                )}
                {currentView === 'admin_users' && <AdminUsersView onLogout={handleLogout} />}
                {currentView === 'admin_plantonistas' && <AdminPlantonistasAuthView showNotification={showNotification} />}
                {currentView === 'admin_config_uti' && <AdminConfigUtiView showNotification={showNotification} />}
                {currentView === 'monitor_reserva' && <ReservaMonitorView inventory={inventory} showNotification={showNotification} userProfile={userProfile} />}
                {currentView === 'suporte_tecnico' && <SupportView userProfile={userProfile} showNotification={showNotification} />}
                {currentView === 'admin_suporte' && <AdminSupportView userProfile={userProfile} showNotification={showNotification} />}
                            </Suspense>
            </main>
        </div >
    );
}

export default App;
