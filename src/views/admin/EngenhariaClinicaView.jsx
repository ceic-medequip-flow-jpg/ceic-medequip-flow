import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
    AlertTriangle, Clock, CheckCircle, MapPin, CalendarClock, Wrench,
    Search, X, XCircle, Send, FileText, Printer, PlusCircle, ClipboardCheck, Edit
} from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { StatusBadge, SearchDropdown } from '../../components/SharedUI';
import { formatItemLocation, formatElapsed, normUpper, normLower } from '../../utils/helpers';

const getCurrentMonthStr = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const formatMonthLabel = (ym) => {
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || '-';
    const [year, month] = ym.split('-');
    return `${month}/${year}`;
};

const formatDateBR = (isoOrDate, withTime = false) => {
    if (!isoOrDate) return '-';
    if (!withTime && /^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) {
        const [y, m, d] = isoOrDate.split('-');
        return `${d}/${m}/${y}`;
    }
    const d = new Date(isoOrDate);
    if (Number.isNaN(d.getTime())) return '-';
    return withTime
        ? d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
        : d.toLocaleDateString('pt-BR');
};

export const EngenhariaClinicaView = ({
    inventory = [],
    userProfile,
    showNotification,
    onSyncEquipment,
    onReturnFromMaintenance,
    onUpdateServiceRequest,
    initialSection = 'preventiva'
}) => {
    const roleUpper = String(userProfile?.role || '').trim().toUpperCase();
    const canManagePreventiveSchedule = ['ADMIN', 'GESTAO', 'GERENCIAL', 'TESTE', 'ADMIN_TESTE'].includes(roleUpper);

    const [mainSection, setMainSection] = useState(initialSection || 'preventiva');
    const [prevTab, setPrevTab] = useState('agendadas');
    const [corrTab, setCorrTab] = useState('ativas');

    useEffect(() => {
        if (initialSection) setMainSection(initialSection);
    }, [initialSection]);

    // ===== ESTADO: PREVENTIVAS (ceic_preventivas) =====
    const [preventivas, setPreventivas] = useState([]);
    const [loadingPrev, setLoadingPrev] = useState(true);
    const [tableMissing, setTableMissing] = useState(false);

    // Formulário de Agendamento (somente Admin/Gestão)
    const [mesReferencia, setMesReferencia] = useState(getCurrentMonthStr());
    const [dataPrevista, setDataPrevista] = useState('');
    const [observacoesAgenda, setObservacoesAgenda] = useState('');
    const [tagsInput, setTagsInput] = useState('');
    const [filterTypeForPick, setFilterTypeForPick] = useState('');
    const [selectedSingleTag, setSelectedSingleTag] = useState('');
    const [selectedTagsChips, setSelectedTagsChips] = useState([]);
    const [isScheduling, setIsScheduling] = useState(false);

    // Filtros das abas de Preventiva
    const [searchPrev, setSearchPrev] = useState('');
    const [historyMonthFilter, setHistoryMonthFilter] = useState('');
    const [historyStatusFilter, setHistoryStatusFilter] = useState('all');

    // Modais de Preventiva
    const [sendModalItem, setSendModalItem] = useState(null);
    const [osNumero, setOsNumero] = useState('');
    const [entreguePor, setEntreguePor] = useState('');
    const [retiradoPor, setRetiradoPor] = useState('');
    const [sendObs, setSendObs] = useState('');

    const [completeModalItem, setCompleteModalItem] = useState(null);
    const [devolvidoPor, setDevolvidoPor] = useState('');
    const [recebidoPor, setRecebidoPor] = useState('');
    const [completeObs, setCompleteObs] = useState('');

    const [cancelModalItem, setCancelModalItem] = useState(null);
    const [cancelReason, setCancelReason] = useState('');

    const [isProcessingAction, setIsProcessingAction] = useState(false);

    // ===== ESTADO: CORRETIVAS (equipamentos status='maintenance' + historico_manutencao) =====
    const [searchCorr, setSearchCorr] = useState('');
    const [corrHistory, setCorrHistory] = useState([]);
    const [loadingCorrHistory, setLoadingCorrHistory] = useState(false);

    const [corrReturnModalItem, setCorrReturnModalItem] = useState(null);
    const [corrReturner, setCorrReturner] = useState('');
    const [corrReceiver, setCorrReceiver] = useState('');
    const [corrBadge, setCorrBadge] = useState('');
    const [corrNotes, setCorrNotes] = useState('');
    const [isSavingCorrReturn, setIsSavingCorrReturn] = useState(false);

    const [editingOsId, setEditingOsId] = useState(null);
    const [editingOsVal, setEditingOsVal] = useState('');

    const operatorName = userProfile?.name || userProfile?.login || 'Equipe CEIC';

    const fetchPreventivas = async () => {
        setLoadingPrev(true);
        try {
            const { data, error } = await supabase
                .from('ceic_preventivas')
                .select('*')
                .order('agendado_em', { ascending: false });

            if (error) {
                const msg = `${error.code || ''} ${error.message || ''}`.toLowerCase();
                if (msg.includes('42p01') || msg.includes('pgrst205') || msg.includes('ceic_preventivas')) {
                    setTableMissing(true);
                } else {
                    console.error('Erro ao carregar ceic_preventivas:', error);
                    showNotification?.('error', `Erro ao carregar preventivas: ${error.message}`);
                }
                setPreventivas([]);
            } else {
                setTableMissing(false);
                setPreventivas(data || []);
            }
        } catch (err) {
            console.error('Erro de conexão ceic_preventivas:', err);
        } finally {
            setLoadingPrev(false);
        }
    };

    const fetchCorrHistory = async () => {
        setLoadingCorrHistory(true);
        try {
            const { data, error } = await supabase
                .from('historico_manutencao')
                .select('*');

            if (!error && Array.isArray(data)) {
                const sorted = [...data].sort((a, b) => {
                    const da = new Date(a.created_at || a.data_retorno || 0).getTime();
                    const db = new Date(b.created_at || b.data_retorno || 0).getTime();
                    return db - da;
                });
                setCorrHistory(sorted);
            }
        } catch (err) {
            console.error('Erro ao buscar historico_manutencao:', err);
        } finally {
            setLoadingCorrHistory(false);
        }
    };

    useEffect(() => {
        fetchPreventivas();
        fetchCorrHistory();

        const channel = supabase
            .channel('ceic_preventivas_realtime')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'ceic_preventivas' }, () => {
                fetchPreventivas();
            })
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, []);

    // Mapas rápidos de equipamentos
    const equipmentById = useMemo(() => {
        const map = new Map();
        (inventory || []).forEach(eq => map.set(String(eq.id), eq));
        return map;
    }, [inventory]);

    const equipmentByTag = useMemo(() => {
        const map = new Map();
        (inventory || []).forEach(eq => {
            if (eq.tag) map.set(normUpper(eq.tag), eq);
        });
        return map;
    }, [inventory]);

    // ===== DERIVADOS: CORRETIVAS =====
    const maintenanceItems = useMemo(
        () => (inventory || []).filter(i => i.status === 'maintenance'),
        [inventory]
    );

    const filteredMaintenanceItems = useMemo(() => {
        if (!searchCorr.trim()) return maintenanceItems;
        const q = normLower(searchCorr);
        return maintenanceItems.filter(item => {
            const hay = normLower(`${item.tag} ${item.type || ''} ${item.model || ''} ${item.previousLocation || ''} ${item.defectDescription || ''} ${item.serviceRequestNumber || ''} ${item.notificationNumber || ''}`);
            return hay.includes(q);
        });
    }, [maintenanceItems, searchCorr]);

    const filteredCorrHistory = useMemo(() => {
        if (!searchCorr.trim()) return corrHistory;
        const q = normLower(searchCorr);
        return corrHistory.filter(row => {
            const eq = equipmentById.get(String(row.equipamento_id));
            const hay = normLower(`${eq?.tag || ''} ${eq?.type || ''} ${eq?.model || ''} ${row.returner || ''} ${row.receiver || ''} ${row.badge || ''} ${row.maintenance_notes || ''}`);
            return hay.includes(q);
        });
    }, [corrHistory, searchCorr, equipmentById]);

    const openCorrReturnModal = (item) => {
        setCorrReturnModalItem(item);
        setCorrReturner('');
        setCorrReceiver(userProfile?.name || '');
        setCorrBadge(userProfile?.badge || userProfile?.login || '');
        setCorrNotes('');
    };

    const handleConfirmCorrReturn = async (e) => {
        e.preventDefault();
        if (!corrReturnModalItem) return;
        if (!corrReturner.trim() || !corrReceiver.trim() || !corrBadge.trim()) {
            showNotification?.('error', 'Preencha os campos obrigatórios (Quem devolveu, Quem recebeu e Matrícula).');
            return;
        }
        setIsSavingCorrReturn(true);
        try {
            await onReturnFromMaintenance?.(corrReturnModalItem.id, {
                returner: corrReturner.trim(),
                receiver: corrReceiver.trim(),
                badge: corrBadge.trim(),
                notes: corrNotes.trim()
            });
            setCorrReturnModalItem(null);
            await fetchCorrHistory();
            if (corrReturnModalItem.preventiveScheduled) {
                await fetchPreventivas();
            }
        } finally {
            setIsSavingCorrReturn(false);
        }
    };

    const handleSaveOsNumber = async (itemId) => {
        if (!onUpdateServiceRequest) return;
        try {
            await onUpdateServiceRequest(itemId, editingOsVal);
            showNotification?.('success', 'Número da OS atualizado!');
            setEditingOsId(null);
            setEditingOsVal('');
        } catch (err) {
            showNotification?.('error', `Erro ao salvar OS: ${err.message}`);
        }
    };

    // Exportação CSV / PDF do Histórico de Corretivas
    const handleExportCorrCsv = () => {
        if (filteredCorrHistory.length === 0) return;
        const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const headers = ['DATA_RETORNO', 'TAG', 'TIPO', 'MODELO', 'DEVOLVIDO_POR', 'RECEBIDO_POR', 'MATRICULA', 'OBSERVACOES'];
        const rows = filteredCorrHistory.map(row => {
            const eq = equipmentById.get(String(row.equipamento_id));
            return [
                formatDateBR(row.created_at || row.data_retorno, true),
                eq?.tag || row.equipamento_id || '-',
                eq?.type || '-',
                eq?.model || '-',
                row.returner || '-',
                row.receiver || '-',
                row.badge || '-',
                row.maintenance_notes || '-'
            ].map(esc).join(',');
        });
        const csv = [headers.join(','), ...rows].join('\n');
        const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `historico-corretivas-ceic-${Date.now()}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const handleExportCorrPdf = () => {
        if (filteredCorrHistory.length === 0) return;
        const printWindow = window.open('', '', 'width=1000,height=700');
        if (!printWindow) {
            alert('O navegador bloqueou a janela pop-up. Permita pop-ups para gerar o PDF.');
            return;
        }
        const nowStr = new Date().toLocaleString('pt-BR');
        const tableRows = filteredCorrHistory.map(row => {
            const eq = equipmentById.get(String(row.equipamento_id));
            return `
                <tr>
                    <td>${formatDateBR(row.created_at || row.data_retorno, true)}</td>
                    <td><strong>${eq?.tag || row.equipamento_id || '-'}</strong></td>
                    <td>${eq?.type || '-'}<br/><span style="color:#666;font-size:10px">${eq?.model || '-'}</span></td>
                    <td>${row.returner || '-'}</td>
                    <td>${row.receiver || '-'} (${row.badge || '-'})</td>
                    <td>${row.maintenance_notes || '-'}</td>
                </tr>
            `;
        }).join('');
        printWindow.document.write(`
            <html>
            <head>
                <title>Histórico de Manutenção Corretiva — CEIC</title>
                <style>
                    body { font-family: Arial, sans-serif; padding: 20px; color: #1f2937; }
                    h1 { color: #ea580c; margin-bottom: 4px; font-size: 20px; }
                    .meta { font-size: 12px; color: #6b7280; margin-bottom: 16px; }
                    table { width: 100%; border-collapse: collapse; font-size: 11px; }
                    th, td { border: 1px solid #d1d5db; padding: 6px; text-align: left; vertical-align: top; }
                    th { background: #f3f4f6; font-weight: bold; }
                </style>
            </head>
            <body>
                <h1>Relatório de Manutenção Corretiva — CEIC</h1>
                <div class="meta">Gerado em: ${nowStr} | Registros: ${filteredCorrHistory.length}</div>
                <table>
                    <thead>
                        <tr>
                            <th>Data Retorno</th>
                            <th>TAG</th>
                            <th>Equipamento</th>
                            <th>Devolvido por (Técnico)</th>
                            <th>Recebido por (CEIC)</th>
                            <th>Observações / Reparo</th>
                        </tr>
                    </thead>
                    <tbody>${tableRows}</tbody>
                </table>
            </body>
            </html>
        `);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => { printWindow.print(); }, 250);
    };

    // ===== DERIVADOS E AÇÕES: PREVENTIVAS =====
    const activePreventiveTags = useMemo(() => {
        const set = new Set();
        preventivas.forEach(p => {
            if (['agendada', 'segregada', 'em_engenharia'].includes(p.status)) {
                set.add(normUpper(p.tag));
            }
        });
        return set;
    }, [preventivas]);

    const equipmentTypes = useMemo(() => {
        const set = new Set();
        (inventory || []).forEach(eq => {
            if (eq.status !== 'inactive' && eq.status !== 'inativo' && eq.type) {
                set.add(eq.type);
            }
        });
        return Array.from(set).sort();
    }, [inventory]);

    const dropdownEquipmentOptions = useMemo(() => {
        return (inventory || [])
            .filter(eq => eq.status !== 'inactive' && eq.status !== 'inativo')
            .filter(eq => !filterTypeForPick || eq.type === filterTypeForPick)
            .filter(eq => !activePreventiveTags.has(normUpper(eq.tag)) && !selectedTagsChips.includes(normUpper(eq.tag)))
            .sort((a, b) => normUpper(a.tag).localeCompare(normUpper(b.tag)))
            .map(eq => ({
                value: normUpper(eq.tag),
                label: `${normUpper(eq.tag)} — ${eq.type || '-'} (${eq.model || '-'}) [${eq.location || 'CEIC'}]`
            }));
    }, [inventory, filterTypeForPick, activePreventiveTags, selectedTagsChips]);

    const handleAddChipFromDropdown = (tag) => {
        const clean = normUpper(tag);
        if (clean && !selectedTagsChips.includes(clean)) {
            setSelectedTagsChips(prev => [...prev, clean]);
        }
        setSelectedSingleTag('');
    };

    const handleRemoveChip = (tag) => {
        setSelectedTagsChips(prev => prev.filter(t => t !== tag));
    };

    const handleScheduleSubmit = async (e) => {
        e.preventDefault();
        if (!canManagePreventiveSchedule) return;
        if (tableMissing) {
            showNotification?.('error', 'Crie a tabela ceic_preventivas no Supabase antes de agendar.');
            return;
        }

        const batchTags = tagsInput
            .split(/[\s,;\n]+/)
            .map(t => normUpper(t))
            .filter(Boolean);

        const allTags = Array.from(new Set([...selectedTagsChips, ...batchTags]));
        if (allTags.length === 0) {
            showNotification?.('error', 'Selecione ao menos um equipamento ou cole uma lista de TAGs.');
            return;
        }
        if (!mesReferencia) {
            showNotification?.('error', 'Informe o Mês de Referência.');
            return;
        }

        setIsScheduling(true);
        let scheduledCount = 0;
        const notFoundTags = [];
        const alreadyActiveTags = [];
        const failedTags = [];
        let lastErrorMsg = '';
        const nowIso = new Date().toISOString();

        for (const tag of allTags) {
            const eq = equipmentByTag.get(tag);
            if (!eq) {
                notFoundTags.push(tag);
                continue;
            }
            if (activePreventiveTags.has(tag)) {
                alreadyActiveTags.push(tag);
                continue;
            }

            try {
                const { error: insertErr } = await supabase
                    .from('ceic_preventivas')
                    .insert([{
                        equipamento_id: String(eq.id),
                        tag: normUpper(eq.tag),
                        equipment_type: eq.type || null,
                        equipment_model: eq.model || null,
                        mes_referencia: mesReferencia,
                        data_prevista: dataPrevista || null,
                        status: 'agendada',
                        agendado_em: nowIso,
                        agendado_por: operatorName,
                        observacoes: observacoesAgenda.trim() || null,
                        updated_at: nowIso
                    }]);

                if (insertErr) throw insertErr;

                const { data: eqUpdated, error: eqErr } = await supabase
                    .from('equipamentos')
                    .update({
                        preventive_scheduled: true,
                        preventive_scheduled_at: nowIso
                    })
                    .eq('id', eq.id)
                    .select();

                if (!eqErr && eqUpdated && eqUpdated[0]) {
                    onSyncEquipment?.(eqUpdated[0]);
                }

                scheduledCount++;
            } catch (err) {
                console.error(`Erro ao agendar preventiva para ${tag}:`, err);
                lastErrorMsg = err?.message || err?.code || '';
                failedTags.push(tag);
            }
        }

        setIsScheduling(false);

        if (scheduledCount > 0) {
            showNotification?.('success', `${scheduledCount} equipamento(s) agendado(s) para preventiva!`);
            setTagsInput('');
            setSelectedTagsChips([]);
            setObservacoesAgenda('');
            setDataPrevista('');
            await fetchPreventivas();
        }
        if (alreadyActiveTags.length > 0) {
            setTimeout(() => {
                showNotification?.('error', `TAG(s) já possuem preventiva ativa: ${alreadyActiveTags.join(', ')}`);
            }, 600);
        }
        if (notFoundTags.length > 0) {
            setTimeout(() => {
                showNotification?.('error', `TAG(s) não encontradas na frota: ${notFoundTags.join(', ')}`);
            }, 1200);
        }
        if (failedTags.length > 0) {
            setTimeout(() => {
                showNotification?.('error', `Falha ao salvar no banco para ${failedTags.join(', ')}${lastErrorMsg ? ` (${lastErrorMsg})` : ''}`);
            }, 1600);
        }
    };

    const handleSegregate = async (prevItem) => {
        const eq = equipmentById.get(String(prevItem.equipamento_id)) || equipmentByTag.get(normUpper(prevItem.tag));
        if (eq && eq.status !== 'available' && eq.status !== 'cleaning' && eq.status !== 'preventive') {
            const proceed = window.confirm(
                `O equipamento ${prevItem.tag} consta atualmente como "${eq.status}" em "${eq.location}".\n\nDeseja realmente segregar este equipamento agora para preventiva na CEIC?`
            );
            if (!proceed) return;
        }

        setIsProcessingAction(true);
        const nowIso = new Date().toISOString();
        try {
            const { error: prevErr } = await supabase
                .from('ceic_preventivas')
                .update({
                    status: 'segregada',
                    segregado_em: nowIso,
                    segregado_por: operatorName,
                    updated_at: nowIso
                })
                .eq('id', prevItem.id);

            if (prevErr) throw prevErr;

            if (eq) {
                const { data: eqUpdated, error: eqErr } = await supabase
                    .from('equipamentos')
                    .update({
                        status: 'preventive',
                        location: 'Ag. Preventiva',
                        specific_location: null,
                        preventive_scheduled: true,
                        preventive_segregated_at: nowIso
                    })
                    .eq('id', eq.id)
                    .select();

                if (eqErr) throw eqErr;
                if (eqUpdated && eqUpdated[0]) onSyncEquipment?.(eqUpdated[0]);
            }

            showNotification?.('success', `Equipamento ${prevItem.tag} segregado na CEIC para preventiva.`);
            await fetchPreventivas();
        } catch (err) {
            console.error('Erro ao segregar preventiva:', err);
            showNotification?.('error', `Erro ao segregar: ${err.message}`);
        } finally {
            setIsProcessingAction(false);
        }
    };

    const openSendModal = (prevItem) => {
        setSendModalItem(prevItem);
        setOsNumero(prevItem.os_numero || '');
        setEntreguePor(operatorName);
        setRetiradoPor('');
        setSendObs(prevItem.observacoes || '');
    };

    const handleConfirmSendToEngineering = async (e) => {
        e.preventDefault();
        if (!sendModalItem) return;
        if (!osNumero.trim() || !entreguePor.trim() || !retiradoPor.trim()) {
            showNotification?.('error', 'Preencha o Nº da OS/Chamado, quem entregou (CEIC) e quem retirou (Engenharia).');
            return;
        }

        setIsProcessingAction(true);
        const nowIso = new Date().toISOString();
        try {
            const { error: prevErr } = await supabase
                .from('ceic_preventivas')
                .update({
                    status: 'em_engenharia',
                    os_numero: osNumero.trim().toUpperCase(),
                    entregue_por: entreguePor.trim(),
                    retirado_por: retiradoPor.trim(),
                    enviado_engenharia_em: nowIso,
                    observacoes: sendObs.trim() || null,
                    updated_at: nowIso
                })
                .eq('id', sendModalItem.id);

            if (prevErr) throw prevErr;

            const eq = equipmentById.get(String(sendModalItem.equipamento_id)) || equipmentByTag.get(normUpper(sendModalItem.tag));
            if (eq) {
                const { data: eqUpdated, error: eqErr } = await supabase
                    .from('equipamentos')
                    .update({
                        status: 'preventive',
                        location: 'Engenharia Clínica'
                    })
                    .eq('id', eq.id)
                    .select();

                if (!eqErr && eqUpdated && eqUpdated[0]) onSyncEquipment?.(eqUpdated[0]);
            }

            showNotification?.('success', `Envio do ${sendModalItem.tag} à Engenharia Clínica registrado (OS ${osNumero.trim().toUpperCase()}).`);
            setSendModalItem(null);
            await fetchPreventivas();
        } catch (err) {
            console.error('Erro ao enviar para Engenharia Clínica:', err);
            showNotification?.('error', `Erro ao registrar envio: ${err.message}`);
        } finally {
            setIsProcessingAction(false);
        }
    };

    const openCompleteModal = (prevItem) => {
        setCompleteModalItem(prevItem);
        setDevolvidoPor('');
        setRecebidoPor(operatorName);
        setCompleteObs(prevItem.observacoes || '');
    };

    const handleConfirmComplete = async (e) => {
        e.preventDefault();
        if (!completeModalItem) return;
        if (!devolvidoPor.trim() || !recebidoPor.trim()) {
            showNotification?.('error', 'Informe quem devolveu (Engenharia) e quem recebeu na CEIC.');
            return;
        }

        setIsProcessingAction(true);
        const nowIso = new Date().toISOString();
        try {
            const { error: prevErr } = await supabase
                .from('ceic_preventivas')
                .update({
                    status: 'concluida',
                    concluido_em: nowIso,
                    devolvido_por: devolvidoPor.trim(),
                    recebido_por: recebidoPor.trim(),
                    observacoes: completeObs.trim() || null,
                    updated_at: nowIso
                })
                .eq('id', completeModalItem.id);

            if (prevErr) throw prevErr;

            const eq = equipmentById.get(String(completeModalItem.equipamento_id)) || equipmentByTag.get(normUpper(completeModalItem.tag));
            if (eq) {
                const { data: eqUpdated, error: eqErr } = await supabase
                    .from('equipamentos')
                    .update({
                        status: 'available',
                        location: 'CEIC',
                        specific_location: null,
                        preventive_scheduled: false,
                        preventive_scheduled_at: null,
                        preventive_segregated_at: null
                    })
                    .eq('id', eq.id)
                    .select();

                if (eqErr) throw eqErr;
                if (eqUpdated && eqUpdated[0]) onSyncEquipment?.(eqUpdated[0]);
            }

            showNotification?.('success', `Preventiva do ${completeModalItem.tag} concluída! Equipamento disponível na CEIC.`);
            setCompleteModalItem(null);
            await fetchPreventivas();
        } catch (err) {
            console.error('Erro ao concluir preventiva:', err);
            showNotification?.('error', `Erro ao concluir preventiva: ${err.message}`);
        } finally {
            setIsProcessingAction(false);
        }
    };

    const openCancelModal = (prevItem) => {
        if (!canManagePreventiveSchedule) return;
        setCancelModalItem(prevItem);
        setCancelReason('');
    };

    const handleConfirmCancel = async (e) => {
        e.preventDefault();
        if (!cancelModalItem || !canManagePreventiveSchedule) return;

        setIsProcessingAction(true);
        const nowIso = new Date().toISOString();
        try {
            const { error: prevErr } = await supabase
                .from('ceic_preventivas')
                .update({
                    status: 'cancelada',
                    cancelado_em: nowIso,
                    cancelado_por: operatorName,
                    motivo_cancelamento: cancelReason.trim() || 'Cancelado manualmente pela gestão',
                    updated_at: nowIso
                })
                .eq('id', cancelModalItem.id);

            if (prevErr) throw prevErr;

            const eq = equipmentById.get(String(cancelModalItem.equipamento_id)) || equipmentByTag.get(normUpper(cancelModalItem.tag));
            if (eq) {
                const eqUpdatePayload = eq.status === 'preventive'
                    ? {
                        status: 'available',
                        location: 'CEIC',
                        specific_location: null,
                        preventive_scheduled: false,
                        preventive_scheduled_at: null,
                        preventive_segregated_at: null
                    }
                    : {
                        preventive_scheduled: false,
                        preventive_scheduled_at: null
                    };

                const { data: eqUpdated, error: eqErr } = await supabase
                    .from('equipamentos')
                    .update(eqUpdatePayload)
                    .eq('id', eq.id)
                    .select();

                if (!eqErr && eqUpdated && eqUpdated[0]) onSyncEquipment?.(eqUpdated[0]);
            }

            showNotification?.('success', `Preventiva da TAG ${cancelModalItem.tag} cancelada.`);
            setCancelModalItem(null);
            await fetchPreventivas();
        } catch (err) {
            console.error('Erro ao cancelar preventiva:', err);
            showNotification?.('error', `Erro ao cancelar: ${err.message}`);
        } finally {
            setIsProcessingAction(false);
        }
    };

    const scheduledList = useMemo(() => preventivas.filter(p => p.status === 'agendada'), [preventivas]);
    const segregatedList = useMemo(() => preventivas.filter(p => p.status === 'segregada'), [preventivas]);
    const engineeringList = useMemo(() => preventivas.filter(p => p.status === 'em_engenharia'), [preventivas]);
    const historyList = useMemo(() => preventivas.filter(p => p.status === 'concluida' || p.status === 'cancelada'), [preventivas]);

    const currentMonth = getCurrentMonthStr();
    const completedThisMonthCount = useMemo(
        () => preventivas.filter(p => p.status === 'concluida' && (p.mes_referencia === currentMonth || (p.concluido_em || '').startsWith(currentMonth))).length,
        [preventivas, currentMonth]
    );

    const availableHistoryMonths = useMemo(() => {
        const set = new Set();
        historyList.forEach(p => { if (p.mes_referencia) set.add(p.mes_referencia); });
        return Array.from(set).sort().reverse();
    }, [historyList]);

    const filterPrevBySearch = (list) => {
        if (!searchPrev.trim()) return list;
        const q = normLower(searchPrev);
        return list.filter(p => {
            const hay = normLower(`${p.tag} ${p.equipment_type || ''} ${p.equipment_model || ''} ${p.os_numero || ''} ${p.agendado_por || ''} ${p.entregue_por || ''} ${p.retirado_por || ''} ${p.devolvido_por || ''} ${p.recebido_por || ''} ${p.observacoes || ''}`);
            return hay.includes(q);
        });
    };

    const filteredScheduled = useMemo(() => filterPrevBySearch(scheduledList), [scheduledList, searchPrev]);
    const filteredSegregated = useMemo(() => filterPrevBySearch(segregatedList), [segregatedList, searchPrev]);
    const filteredEngineering = useMemo(() => filterPrevBySearch(engineeringList), [engineeringList, searchPrev]);
    const filteredHistory = useMemo(() => {
        return filterPrevBySearch(historyList)
            .filter(p => !historyMonthFilter || p.mes_referencia === historyMonthFilter)
            .filter(p => historyStatusFilter === 'all' || p.status === historyStatusFilter);
    }, [historyList, searchPrev, historyMonthFilter, historyStatusFilter]);

    // Exportação CSV / PDF do Histórico de Preventivas
    const handleExportPrevCsv = () => {
        if (filteredHistory.length === 0) return;
        const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const headers = [
            'TAG', 'TIPO', 'MODELO', 'MES_REF', 'DATA_PREVISTA', 'STATUS', 'OS_ENGENHARIA',
            'AGENDADO_EM', 'AGENDADO_POR', 'SEGREGADO_EM', 'ENVIADO_ENGENHARIA_EM',
            'ENTREGUE_POR_CEIC', 'RETIRADO_POR_ENG', 'CONCLUIDO_EM', 'DEVOLVIDO_POR_ENG',
            'RECEBIDO_POR_CEIC', 'OBSERVACOES_MOTIVO'
        ];
        const rows = filteredHistory.map(p => [
            p.tag,
            p.equipment_type || '-',
            p.equipment_model || '-',
            formatMonthLabel(p.mes_referencia),
            formatDateBR(p.data_prevista),
            p.status === 'concluida' ? 'Concluída' : 'Cancelada',
            p.os_numero || '-',
            formatDateBR(p.agendado_em, true),
            p.agendado_por || '-',
            formatDateBR(p.segregado_em, true),
            formatDateBR(p.enviado_engenharia_em, true),
            p.entregue_por || '-',
            p.retirado_por || '-',
            formatDateBR(p.concluido_em || p.cancelado_em, true),
            p.devolvido_por || '-',
            p.recebido_por || '-',
            p.status === 'cancelada' ? (p.motivo_cancelamento || p.observacoes || '-') : (p.observacoes || '-')
        ].map(esc).join(','));

        const csv = [headers.join(','), ...rows].join('\n');
        const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `historico-preventivas-ceic-${Date.now()}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const handleExportPrevPdf = () => {
        if (filteredHistory.length === 0) return;
        const printWindow = window.open('', '', 'width=1000,height=700');
        if (!printWindow) {
            alert('O navegador bloqueou a janela pop-up. Permita pop-ups para gerar o PDF.');
            return;
        }
        const nowStr = new Date().toLocaleString('pt-BR');
        const tableRows = filteredHistory.map(p => `
            <tr>
                <td><strong>${p.tag}</strong></td>
                <td>${p.equipment_type || '-'}<br/><span style="color:#666;font-size:10px">${p.equipment_model || '-'}</span></td>
                <td>${formatMonthLabel(p.mes_referencia)}</td>
                <td><strong>${p.os_numero || '-'}</strong></td>
                <td>${p.status === 'concluida' ? '<span style="color:#047857;font-weight:bold">Concluída</span>' : '<span style="color:#b91c1c;font-weight:bold">Cancelada</span>'}</td>
                <td>${formatDateBR(p.enviado_engenharia_em, true)}</td>
                <td>${formatDateBR(p.concluido_em || p.cancelado_em, true)}</td>
                <td>${p.entregue_por || '-'} / ${p.retirado_por || '-'}</td>
                <td>${p.devolvido_por || '-'} / ${p.recebido_por || '-'}</td>
                <td>${p.status === 'cancelada' ? (p.motivo_cancelamento || '-') : (p.observacoes || '-')}</td>
            </tr>
        `).join('');
        printWindow.document.write(`
            <html>
            <head>
                <title>Histórico de Manutenção Preventiva — CEIC</title>
                <style>
                    body { font-family: Arial, sans-serif; padding: 20px; color: #1f2937; }
                    h1 { color: #ea580c; margin-bottom: 4px; font-size: 20px; }
                    .meta { font-size: 12px; color: #6b7280; margin-bottom: 16px; }
                    table { width: 100%; border-collapse: collapse; font-size: 11px; }
                    th, td { border: 1px solid #d1d5db; padding: 6px; text-align: left; vertical-align: top; }
                    th { background: #f3f4f6; font-weight: bold; }
                </style>
            </head>
            <body>
                <h1>Relatório de Manutenção Preventiva — CEIC</h1>
                <div class="meta">Gerado em: ${nowStr} | Registros: ${filteredHistory.length}</div>
                <table>
                    <thead>
                        <tr>
                            <th>TAG</th>
                            <th>Equipamento</th>
                            <th>Mês Ref.</th>
                            <th>Nº OS</th>
                            <th>Status</th>
                            <th>Envio Eng.</th>
                            <th>Conclusão/Canc.</th>
                            <th>Entrega (CEIC / Eng.)</th>
                            <th>Retorno (Eng. / CEIC)</th>
                            <th>Obs. / Motivo</th>
                        </tr>
                    </thead>
                    <tbody>${tableRows}</tbody>
                </table>
            </body>
            </html>
        `);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => { printWindow.print(); }, 250);
    };

    return (
        <div className="space-y-6 pb-20 animate-fade-in max-w-6xl mx-auto">
            {/* Cabeçalho */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                        <Wrench className="text-orange-600" /> Engenharia Clínica
                    </h2>
                    <p className="text-sm text-gray-500 mt-1">
                        Gestão unificada de manutenções preventivas e corretivas (integradas à triagem, higienização e estoque).
                    </p>
                </div>

                {/* Seletor Principal: Preventiva vs Corretiva */}
                <div className="flex bg-gray-100 p-1 rounded-xl border border-gray-200 self-start md:self-auto">
                    <button
                        type="button"
                        onClick={() => setMainSection('preventiva')}
                        className={`px-4 py-2.5 rounded-lg text-sm font-bold flex items-center gap-2 transition-all ${
                            mainSection === 'preventiva'
                                ? 'bg-white text-blue-700 shadow-sm'
                                : 'text-gray-600 hover:text-gray-800'
                        }`}
                    >
                        <CalendarClock size={17} />
                        <span>Preventivas</span>
                        <span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full">
                            {scheduledList.length + segregatedList.length + engineeringList.length}
                        </span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setMainSection('corretiva')}
                        className={`px-4 py-2.5 rounded-lg text-sm font-bold flex items-center gap-2 transition-all ${
                            mainSection === 'corretiva'
                                ? 'bg-white text-orange-700 shadow-sm'
                                : 'text-gray-600 hover:text-gray-800'
                        }`}
                    >
                        <Wrench size={17} />
                        <span>Corretivas</span>
                        <span className="bg-orange-100 text-orange-800 text-xs px-2 py-0.5 rounded-full">
                            {maintenanceItems.length}
                        </span>
                    </button>
                </div>
            </div>

            {/* KPIs Consolidados (5 cartões clicáveis) */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <button type="button" onClick={() => { setMainSection('corretiva'); setCorrTab('ativas'); }}
                    className={`text-left bg-white p-4 rounded-xl shadow-sm border-l-4 border-red-500 hover:bg-red-50/40 transition-colors ${mainSection === 'corretiva' && corrTab === 'ativas' ? 'ring-2 ring-red-300' : ''}`}>
                    <p className="text-[11px] font-bold text-gray-400 uppercase">Corretivas Ativas</p>
                    <p className="text-3xl font-bold text-red-600 mt-1">{maintenanceItems.length}</p>
                    <p className="text-[11px] text-gray-500 mt-0.5">Com defeito / reparo</p>
                </button>
                <button type="button" onClick={() => { setMainSection('preventiva'); setPrevTab('agendadas'); }}
                    className={`text-left bg-white p-4 rounded-xl shadow-sm border-l-4 border-orange-500 hover:bg-orange-50/40 transition-colors ${mainSection === 'preventiva' && prevTab === 'agendadas' ? 'ring-2 ring-orange-300' : ''}`}>
                    <p className="text-[11px] font-bold text-gray-400 uppercase">Prev. Agendadas</p>
                    <p className="text-3xl font-bold text-orange-600 mt-1">{scheduledList.length}</p>
                    <p className="text-[11px] text-gray-500 mt-0.5">Aguard. segregação</p>
                </button>
                <button type="button" onClick={() => { setMainSection('preventiva'); setPrevTab('segregadas'); }}
                    className={`text-left bg-white p-4 rounded-xl shadow-sm border-l-4 border-purple-500 hover:bg-purple-50/40 transition-colors ${mainSection === 'preventiva' && prevTab === 'segregadas' ? 'ring-2 ring-purple-300' : ''}`}>
                    <p className="text-[11px] font-bold text-gray-400 uppercase">Prev. Segregadas</p>
                    <p className="text-3xl font-bold text-purple-600 mt-1">{segregatedList.length}</p>
                    <p className="text-[11px] text-gray-500 mt-0.5">Retidas na CEIC</p>
                </button>
                <button type="button" onClick={() => { setMainSection('preventiva'); setPrevTab('engenharia'); }}
                    className={`text-left bg-white p-4 rounded-xl shadow-sm border-l-4 border-blue-500 hover:bg-blue-50/40 transition-colors ${mainSection === 'preventiva' && prevTab === 'engenharia' ? 'ring-2 ring-blue-300' : ''}`}>
                    <p className="text-[11px] font-bold text-gray-400 uppercase">Prev. Engenharia</p>
                    <p className="text-3xl font-bold text-blue-600 mt-1">{engineeringList.length}</p>
                    <p className="text-[11px] text-gray-500 mt-0.5">Com OS em andamento</p>
                </button>
                <button type="button" onClick={() => { setMainSection('preventiva'); setPrevTab('historico'); }}
                    className={`col-span-2 md:col-span-1 text-left bg-white p-4 rounded-xl shadow-sm border-l-4 border-emerald-500 hover:bg-emerald-50/40 transition-colors ${mainSection === 'preventiva' && prevTab === 'historico' ? 'ring-2 ring-emerald-300' : ''}`}>
                    <p className="text-[11px] font-bold text-gray-400 uppercase">Prev. Concluídas</p>
                    <p className="text-3xl font-bold text-emerald-600 mt-1">{completedThisMonthCount}</p>
                    <p className="text-[11px] text-gray-500 mt-0.5">No mês ({historyList.length} total)</p>
                </button>
            </div>

            {/* ================================================================= */}
            {/* MÓDULO 1: MANUTENÇÃO PREVENTIVA                                   */}
            {/* ================================================================= */}
            {mainSection === 'preventiva' && (
                <div className="space-y-6 animate-fade-in">
                    {tableMissing && (
                        <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-5 text-amber-900 shadow-sm">
                            <div className="flex items-start gap-3">
                                <AlertTriangle className="text-amber-600 shrink-0 mt-0.5" size={24} />
                                <div>
                                    <h3 className="font-bold text-base">Tabela <code>ceic_preventivas</code> ainda não encontrada no Supabase</h3>
                                    <p className="text-sm mt-1">
                                        Execute o script SQL no <strong>SQL Editor</strong> do Supabase e clique em recarregar.
                                    </p>
                                    <button type="button" onClick={fetchPreventivas} className="mt-3 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold rounded-lg transition-colors">
                                        Recarregar
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Card de Agendamento — EXCLUSIVO PARA ADMIN / GESTÃO */}
                    {canManagePreventiveSchedule && (
                        <form onSubmit={handleScheduleSubmit} className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 space-y-5">
                            <div className="flex items-start gap-4">
                                <div className="p-3 bg-orange-50 text-orange-600 rounded-xl shrink-0">
                                    <PlusCircle size={24} />
                                </div>
                                <div>
                                    <h3 className="font-bold text-gray-800 text-lg">Agendar Manutenção Preventiva</h3>
                                    <p className="text-sm text-gray-600 mt-0.5">
                                        Busque equipamentos individualmente ou cole várias TAGs em lote. O sistema bloqueará entregas e reterá automaticamente o item ao finalizar a higienização.
                                    </p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div>
                                    <label className="label font-bold text-gray-700">Mês de Referência *</label>
                                    <input type="month" className="input" value={mesReferencia}
                                        onChange={(e) => setMesReferencia(e.target.value)} required />
                                </div>
                                <div>
                                    <label className="label font-bold text-gray-700">Data Prevista <span className="text-gray-400 font-normal">(Opcional)</span></label>
                                    <input type="date" className="input" value={dataPrevista}
                                        onChange={(e) => setDataPrevista(e.target.value)} />
                                </div>
                                <div>
                                    <label className="label font-bold text-gray-700">Observações <span className="text-gray-400 font-normal">(Opcional)</span></label>
                                    <input type="text" className="input" value={observacoesAgenda}
                                        onChange={(e) => setObservacoesAgenda(e.target.value)}
                                        placeholder="Ex: Preventiva semestral, calibração..." />
                                </div>
                            </div>

                            <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 space-y-3">
                                <p className="text-xs font-bold text-gray-600 uppercase">Adicionar por Busca Individual</p>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                    <div>
                                        <label className="label text-xs text-gray-500">Filtrar por Tipo (Opcional)</label>
                                        <select className="input text-sm" value={filterTypeForPick}
                                            onChange={(e) => setFilterTypeForPick(e.target.value)}>
                                            <option value="">Todos os tipos ({equipmentTypes.length})</option>
                                            {equipmentTypes.map(t => (
                                                <option key={t} value={t}>{t}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="label text-xs text-gray-500">Selecionar Equipamento (TAG / Modelo)</label>
                                        <SearchDropdown
                                            value={selectedSingleTag}
                                            onChange={handleAddChipFromDropdown}
                                            options={dropdownEquipmentOptions}
                                            placeholder="Clique para buscar por TAG, tipo ou modelo..."
                                            className="text-sm"
                                        />
                                    </div>
                                </div>

                                {selectedTagsChips.length > 0 && (
                                    <div className="flex flex-wrap gap-2 pt-1">
                                        {selectedTagsChips.map(tag => (
                                            <span key={tag} className="inline-flex items-center gap-1.5 bg-orange-100 text-orange-900 border border-orange-300 px-3 py-1 rounded-full text-xs font-mono font-bold">
                                                {tag}
                                                <button type="button" onClick={() => handleRemoveChip(tag)} className="text-orange-600 hover:text-orange-900">
                                                    <X size={14} />
                                                </button>
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="flex flex-col md:flex-row gap-4">
                                <div className="flex-1">
                                    <label className="label text-xs font-bold text-gray-500 uppercase">Ou cole uma lista de TAGs em lote (vírgula, espaço ou quebra de linha)</label>
                                    <textarea
                                        className="input min-h-[76px] font-mono text-sm"
                                        placeholder="Ex: EVEN0001, EAFQ0002&#10;EVEN0039"
                                        value={tagsInput}
                                        onChange={(e) => setTagsInput(e.target.value)}
                                    />
                                </div>
                                <div className="flex items-end">
                                    <button
                                        type="submit"
                                        disabled={isScheduling || tableMissing}
                                        className="btn-primary bg-orange-600 hover:bg-orange-700 shadow-md shadow-orange-200 h-[76px] md:w-52 whitespace-nowrap flex flex-col items-center justify-center gap-1"
                                    >
                                        <CalendarClock size={20} />
                                        <span>{isScheduling ? 'Agendando...' : 'Agendar Preventiva'}</span>
                                    </button>
                                </div>
                            </div>
                        </form>
                    )}

                    {/* Painel das 4 Etapas de Preventivas */}
                    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                        <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-gray-200">
                            <button type="button" onClick={() => setPrevTab('agendadas')}
                                className={`py-4 px-3 text-sm font-bold transition-colors flex items-center justify-center gap-2 ${prevTab === 'agendadas' ? 'text-orange-700 border-b-2 border-orange-600 bg-orange-50/40' : 'text-gray-500 hover:bg-gray-50'}`}>
                                <span>1. Agendadas</span>
                                <span className="bg-orange-100 text-orange-800 py-0.5 px-2 rounded-full text-xs">{scheduledList.length}</span>
                            </button>
                            <button type="button" onClick={() => setPrevTab('segregadas')}
                                className={`py-4 px-3 text-sm font-bold transition-colors flex items-center justify-center gap-2 ${prevTab === 'segregadas' ? 'text-purple-700 border-b-2 border-purple-600 bg-purple-50/40' : 'text-gray-500 hover:bg-gray-50'}`}>
                                <span>2. Segregadas CEIC</span>
                                <span className="bg-purple-100 text-purple-800 py-0.5 px-2 rounded-full text-xs">{segregatedList.length}</span>
                            </button>
                            <button type="button" onClick={() => setPrevTab('engenharia')}
                                className={`py-4 px-3 text-sm font-bold transition-colors flex items-center justify-center gap-2 ${prevTab === 'engenharia' ? 'text-blue-700 border-b-2 border-blue-600 bg-blue-50/40' : 'text-gray-500 hover:bg-gray-50'}`}>
                                <span>3. Engenharia Clínica</span>
                                <span className="bg-blue-100 text-blue-800 py-0.5 px-2 rounded-full text-xs">{engineeringList.length}</span>
                            </button>
                            <button type="button" onClick={() => setPrevTab('historico')}
                                className={`py-4 px-3 text-sm font-bold transition-colors flex items-center justify-center gap-2 ${prevTab === 'historico' ? 'text-emerald-700 border-b-2 border-emerald-600 bg-emerald-50/40' : 'text-gray-500 hover:bg-gray-50'}`}>
                                <span>4. Histórico</span>
                                <span className="bg-emerald-100 text-emerald-800 py-0.5 px-2 rounded-full text-xs">{historyList.length}</span>
                            </button>
                        </div>

                        <div className="p-4 bg-gray-50 border-b border-gray-200 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                            <div className="relative flex-1 max-w-md">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 z-20 pointer-events-none" size={16} />
                                <input
                                    type="text"
                                    className="input pl-10 text-sm"
                                    placeholder="Buscar por TAG, tipo, modelo, OS ou responsável..."
                                    value={searchPrev}
                                    onChange={(e) => setSearchPrev(e.target.value)}
                                />
                            </div>

                            {prevTab === 'historico' && (
                                <div className="flex flex-wrap items-center gap-2">
                                    <select className="input text-sm w-auto py-2" value={historyMonthFilter}
                                        onChange={(e) => setHistoryMonthFilter(e.target.value)}>
                                        <option value="">Todos os meses</option>
                                        {availableHistoryMonths.map(m => (
                                            <option key={m} value={m}>{formatMonthLabel(m)}</option>
                                        ))}
                                    </select>
                                    <select className="input text-sm w-auto py-2" value={historyStatusFilter}
                                        onChange={(e) => setHistoryStatusFilter(e.target.value)}>
                                        <option value="all">Concluídas + Canceladas</option>
                                        <option value="concluida">Apenas Concluídas</option>
                                        <option value="cancelada">Apenas Canceladas</option>
                                    </select>
                                    <button type="button" onClick={handleExportPrevCsv} disabled={filteredHistory.length === 0}
                                        className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors">
                                        <FileText size={15} /> Excel (CSV)
                                    </button>
                                    <button type="button" onClick={handleExportPrevPdf} disabled={filteredHistory.length === 0}
                                        className="px-3 py-2 bg-gray-700 hover:bg-gray-800 disabled:opacity-40 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors">
                                        <Printer size={15} /> PDF / Imprimir
                                    </button>
                                </div>
                            )}
                        </div>

                        {loadingPrev ? (
                            <div className="p-12 text-center text-gray-400">Carregando plano de preventivas...</div>
                        ) : (
                            <div className="overflow-x-auto">
                                {prevTab === 'agendadas' && (
                                    <table className="w-full text-left">
                                        <thead className="bg-gray-50 border-b border-gray-100">
                                            <tr>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Equipamento</th>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Mês / Previsão</th>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Status Atual / Local</th>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Observações</th>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Ações</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 bg-white">
                                            {filteredScheduled.length > 0 ? filteredScheduled.map(item => {
                                                const eq = equipmentById.get(String(item.equipamento_id)) || equipmentByTag.get(normUpper(item.tag));
                                                const isAtCeicAvailable = eq && eq.status === 'available';
                                                return (
                                                    <tr key={item.id} className="hover:bg-orange-50/30 transition-colors">
                                                        <td className="p-4">
                                                            <span className="font-mono font-bold text-gray-800 block">{item.tag}</span>
                                                            <span className="text-xs font-semibold text-gray-600 block">{item.equipment_type || eq?.type || '-'}</span>
                                                            <span className="text-xs text-gray-400">{item.equipment_model || eq?.model || '-'}</span>
                                                        </td>
                                                        <td className="p-4 text-sm">
                                                            <span className="font-bold text-orange-800 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded text-xs">
                                                                {formatMonthLabel(item.mes_referencia)}
                                                            </span>
                                                            {item.data_prevista && (
                                                                <div className="text-xs text-gray-500 mt-1">Prev: {formatDateBR(item.data_prevista)}</div>
                                                            )}
                                                            <div className="text-[11px] text-gray-400 mt-0.5">Por: {item.agendado_por || '-'}</div>
                                                        </td>
                                                        <td className="p-4">
                                                            {eq ? (
                                                                <>
                                                                    <StatusBadge status={eq.status} />
                                                                    <div className="text-xs text-gray-600 mt-1 flex items-center gap-1">
                                                                        <MapPin size={13} /> {formatItemLocation(eq)}
                                                                    </div>
                                                                </>
                                                            ) : (
                                                                <span className="text-xs text-red-500">Não localizado na frota</span>
                                                            )}
                                                        </td>
                                                        <td className="p-4 text-xs text-gray-600 max-w-xs">
                                                            {item.observacoes || <span className="text-gray-300">-</span>}
                                                        </td>
                                                        <td className="p-4">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <button
                                                                    type="button"
                                                                    disabled={isProcessingAction}
                                                                    onClick={() => handleSegregate(item)}
                                                                    className={`px-3 py-2 font-bold text-xs rounded-lg border shadow-sm transition-colors flex items-center gap-1.5 ${
                                                                        isAtCeicAvailable
                                                                            ? 'bg-orange-600 text-white border-orange-600 hover:bg-orange-700'
                                                                            : 'bg-orange-50 text-orange-800 border-orange-200 hover:bg-orange-100'
                                                                    }`}
                                                                >
                                                                    <AlertTriangle size={14} /> {isAtCeicAvailable ? 'Segregar na CEIC' : 'Segregar Manual'}
                                                                </button>
                                                                {canManagePreventiveSchedule && (
                                                                    <button
                                                                        type="button"
                                                                        disabled={isProcessingAction}
                                                                        onClick={() => openCancelModal(item)}
                                                                        className="px-3 py-2 bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 font-bold text-xs rounded-lg flex items-center gap-1 transition-colors"
                                                                    >
                                                                        <XCircle size={14} /> Cancelar
                                                                    </button>
                                                                )}
                                                            </div>
                                                            {!isAtCeicAvailable && eq && (
                                                                <p className="text-[11px] text-gray-400 italic mt-1">Retenção automática ao retornar da higienização.</p>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            }) : (
                                                <tr>
                                                    <td colSpan="5" className="p-12 text-center text-gray-400">
                                                        Nenhuma preventiva agendada aguardando segregação.
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                )}

                                {prevTab === 'segregadas' && (
                                    <table className="w-full text-left">
                                        <thead className="bg-gray-50 border-b border-gray-100">
                                            <tr>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Equipamento</th>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Mês Ref. / Data Segregação</th>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Tempo Segregado</th>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Observações</th>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Ações</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 bg-white">
                                            {filteredSegregated.length > 0 ? filteredSegregated.map(item => (
                                                <tr key={item.id} className="hover:bg-purple-50/30 transition-colors">
                                                    <td className="p-4">
                                                        <span className="font-mono font-bold text-gray-800 block">{item.tag}</span>
                                                        <span className="text-xs font-semibold text-gray-600 block">{item.equipment_type || '-'}</span>
                                                        <span className="text-xs text-gray-400">{item.equipment_model || '-'}</span>
                                                    </td>
                                                    <td className="p-4 text-xs text-gray-600">
                                                        <span className="font-bold text-purple-800 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded">
                                                            {formatMonthLabel(item.mes_referencia)}
                                                        </span>
                                                        <div className="mt-1">Segregado: {formatDateBR(item.segregado_em, true)}</div>
                                                        <div className="text-gray-400">Por: {item.segregado_por || '-'}</div>
                                                    </td>
                                                    <td className="p-4">
                                                        <span className="px-2.5 py-1 bg-purple-50 text-purple-800 text-xs font-bold border border-purple-200 rounded-lg inline-flex items-center gap-1">
                                                            <Clock size={14} /> {formatElapsed(item.segregado_em || item.agendado_em)}
                                                        </span>
                                                    </td>
                                                    <td className="p-4 text-xs text-gray-600 max-w-xs">
                                                        {item.observacoes || <span className="text-gray-300">-</span>}
                                                    </td>
                                                    <td className="p-4">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <button
                                                                type="button"
                                                                disabled={isProcessingAction}
                                                                onClick={() => openSendModal(item)}
                                                                className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-lg shadow-sm flex items-center gap-1.5 transition-colors"
                                                            >
                                                                <Send size={14} /> Enviar p/ Engenharia
                                                            </button>
                                                            {canManagePreventiveSchedule && (
                                                                <button
                                                                    type="button"
                                                                    disabled={isProcessingAction}
                                                                    onClick={() => openCancelModal(item)}
                                                                    className="px-3 py-2 bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 font-bold text-xs rounded-lg flex items-center gap-1 transition-colors"
                                                                >
                                                                    <XCircle size={14} /> Cancelar
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            )) : (
                                                <tr>
                                                    <td colSpan="5" className="p-12 text-center text-gray-400">
                                                        Nenhum equipamento segregado na CEIC aguardando envio à Engenharia Clínica.
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                )}

                                {prevTab === 'engenharia' && (
                                    <table className="w-full text-left">
                                        <thead className="bg-gray-50 border-b border-gray-100">
                                            <tr>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Equipamento</th>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Nº OS / Chamado</th>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Entrega / Responsáveis</th>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Tempo na Engenharia</th>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Ação</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 bg-white">
                                            {filteredEngineering.length > 0 ? filteredEngineering.map(item => (
                                                <tr key={item.id} className="hover:bg-blue-50/30 transition-colors">
                                                    <td className="p-4">
                                                        <span className="font-mono font-bold text-gray-800 block">{item.tag}</span>
                                                        <span className="text-xs font-semibold text-gray-600 block">{item.equipment_type || '-'}</span>
                                                        <span className="text-xs text-gray-400">{item.equipment_model || '-'}</span>
                                                    </td>
                                                    <td className="p-4">
                                                        <span className="font-mono font-bold text-blue-900 bg-blue-100 border border-blue-300 px-2.5 py-1 rounded-lg text-xs inline-flex items-center gap-1">
                                                            <Wrench size={13} /> {item.os_numero || 'Sem OS'}
                                                        </span>
                                                        <div className="text-[11px] text-gray-500 mt-1">Ref: {formatMonthLabel(item.mes_referencia)}</div>
                                                    </td>
                                                    <td className="p-4 text-xs text-gray-600 space-y-0.5">
                                                        <div><strong>Envio:</strong> {formatDateBR(item.enviado_engenharia_em, true)}</div>
                                                        <div><strong>CEIC (Entregou):</strong> {item.entregue_por || '-'}</div>
                                                        <div><strong>Eng. (Retirou):</strong> {item.retirado_por || '-'}</div>
                                                        {item.observacoes && <div className="text-gray-500 italic pt-1">Obs: {item.observacoes}</div>}
                                                    </td>
                                                    <td className="p-4">
                                                        <span className="px-2.5 py-1 bg-amber-50 text-amber-800 text-xs font-bold border border-amber-200 rounded-lg inline-flex items-center gap-1">
                                                            <Clock size={14} /> {formatElapsed(item.enviado_engenharia_em)}
                                                        </span>
                                                    </td>
                                                    <td className="p-4">
                                                        <button
                                                            type="button"
                                                            disabled={isProcessingAction}
                                                            onClick={() => openCompleteModal(item)}
                                                            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow-sm flex items-center gap-1.5 transition-colors"
                                                        >
                                                            <CheckCircle size={15} /> Registrar Retorno / Concluir
                                                        </button>
                                                    </td>
                                                </tr>
                                            )) : (
                                                <tr>
                                                    <td colSpan="5" className="p-12 text-center text-gray-400">
                                                        Nenhum equipamento em preventiva na Engenharia Clínica no momento.
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                )}

                                {prevTab === 'historico' && (
                                    <table className="w-full text-left">
                                        <thead className="bg-gray-50 border-b border-gray-100">
                                            <tr>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Equipamento</th>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Mês / OS</th>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Status</th>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Datas</th>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Responsáveis</th>
                                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Obs. / Motivo</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 bg-white">
                                            {filteredHistory.length > 0 ? filteredHistory.map(item => (
                                                <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                                                    <td className="p-4">
                                                        <span className="font-mono font-bold text-gray-800 block">{item.tag}</span>
                                                        <span className="text-xs font-semibold text-gray-600 block">{item.equipment_type || '-'}</span>
                                                        <span className="text-xs text-gray-400">{item.equipment_model || '-'}</span>
                                                    </td>
                                                    <td className="p-4 text-xs">
                                                        <div className="font-bold text-gray-700">{formatMonthLabel(item.mes_referencia)}</div>
                                                        {item.os_numero && (
                                                            <span className="font-mono bg-blue-50 text-blue-800 border border-blue-200 px-1.5 py-0.5 rounded mt-1 inline-block font-bold">
                                                                OS: {item.os_numero}
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="p-4">
                                                        {item.status === 'concluida' ? (
                                                            <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-md text-xs font-bold inline-flex items-center gap-1">
                                                                <ClipboardCheck size={13} /> Concluída
                                                            </span>
                                                        ) : (
                                                            <span className="px-2.5 py-1 bg-red-100 text-red-700 border border-red-200 rounded-md text-xs font-bold inline-flex items-center gap-1">
                                                                <XCircle size={13} /> Cancelada
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="p-4 text-xs text-gray-600 space-y-0.5">
                                                        <div><strong>Agend.:</strong> {formatDateBR(item.agendado_em, true)}</div>
                                                        {item.enviado_engenharia_em && <div><strong>Eng.:</strong> {formatDateBR(item.enviado_engenharia_em, true)}</div>}
                                                        {item.concluido_em && <div className="text-emerald-700"><strong>Concl.:</strong> {formatDateBR(item.concluido_em, true)}</div>}
                                                        {item.cancelado_em && <div className="text-red-600"><strong>Canc.:</strong> {formatDateBR(item.cancelado_em, true)}</div>}
                                                    </td>
                                                    <td className="p-4 text-xs text-gray-600 space-y-0.5">
                                                        {item.status === 'concluida' ? (
                                                            <>
                                                                <div><strong>Envio:</strong> {item.entregue_por || '-'} ➔ {item.retirado_por || '-'}</div>
                                                                <div><strong>Retorno:</strong> {item.devolvido_por || '-'} ➔ {item.recebido_por || '-'}</div>
                                                            </>
                                                        ) : (
                                                            <div><strong>Cancelado por:</strong> {item.cancelado_por || '-'}</div>
                                                        )}
                                                    </td>
                                                    <td className="p-4 text-xs text-gray-600 max-w-xs">
                                                        {item.status === 'cancelada'
                                                            ? (item.motivo_cancelamento || '-')
                                                            : (item.observacoes || <span className="text-gray-300">-</span>)}
                                                    </td>
                                                </tr>
                                            )) : (
                                                <tr>
                                                    <td colSpan="6" className="p-12 text-center text-gray-400">
                                                        Nenhum registro encontrado no histórico com os filtros atuais.
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ================================================================= */}
            {/* MÓDULO 2: MANUTENÇÃO CORRETIVA (CHECK-IN COM DEFEITO)             */}
            {/* ================================================================= */}
            {mainSection === 'corretiva' && (
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden animate-fade-in">
                    <div className="grid grid-cols-2 border-b border-gray-200">
                        <button type="button" onClick={() => setCorrTab('ativas')}
                            className={`py-4 px-3 text-sm font-bold transition-colors flex items-center justify-center gap-2 ${corrTab === 'ativas' ? 'text-orange-700 border-b-2 border-orange-600 bg-orange-50/40' : 'text-gray-500 hover:bg-gray-50'}`}>
                            <AlertTriangle size={16} />
                            <span>Em Manutenção Corretiva</span>
                            <span className="bg-orange-100 text-orange-800 py-0.5 px-2 rounded-full text-xs">{maintenanceItems.length}</span>
                        </button>
                        <button type="button" onClick={() => { setCorrTab('historico'); fetchCorrHistory(); }}
                            className={`py-4 px-3 text-sm font-bold transition-colors flex items-center justify-center gap-2 ${corrTab === 'historico' ? 'text-emerald-700 border-b-2 border-emerald-600 bg-emerald-50/40' : 'text-gray-500 hover:bg-gray-50'}`}>
                            <ClipboardCheck size={16} />
                            <span>Histórico de Corretivas</span>
                            <span className="bg-emerald-100 text-emerald-800 py-0.5 px-2 rounded-full text-xs">{corrHistory.length}</span>
                        </button>
                    </div>

                    <div className="p-4 bg-gray-50 border-b border-gray-200 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                        <div className="relative flex-1 max-w-md">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 z-20 pointer-events-none" size={16} />
                            <input
                                type="text"
                                className="input pl-10 text-sm"
                                placeholder="Buscar por TAG, tipo, modelo, setor, defeito ou OS..."
                                value={searchCorr}
                                onChange={(e) => setSearchCorr(e.target.value)}
                            />
                        </div>

                        {corrTab === 'historico' && (
                            <div className="flex flex-wrap items-center gap-2">
                                <button type="button" onClick={handleExportCorrCsv} disabled={filteredCorrHistory.length === 0}
                                    className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors">
                                    <FileText size={15} /> Excel (CSV)
                                </button>
                                <button type="button" onClick={handleExportCorrPdf} disabled={filteredCorrHistory.length === 0}
                                    className="px-3 py-2 bg-gray-700 hover:bg-gray-800 disabled:opacity-40 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors">
                                    <Printer size={15} /> PDF / Imprimir
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Sub-aba 1: Corretivas Ativas */}
                    {corrTab === 'ativas' && (
                        <div className="p-5">
                            {filteredMaintenanceItems.length > 0 ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {filteredMaintenanceItems.map(item => (
                                        <div key={item.id} className="bg-white p-5 rounded-xl shadow-sm border border-orange-200 relative flex flex-col">
                                            <div className="flex justify-between items-start gap-2 mb-3">
                                                <div>
                                                    <h3 className="font-mono font-bold text-xl text-gray-800">{item.tag}</h3>
                                                    <p className="text-xs font-bold text-gray-500 uppercase">{item.type || '-'}</p>
                                                    <p className="text-xs text-gray-400">{item.model || '-'}</p>
                                                </div>
                                                <div className="flex flex-col items-end gap-1">
                                                    <span className="bg-red-50 text-red-700 text-xs px-2 py-1 rounded font-bold border border-red-100 flex items-center gap-1">
                                                        <AlertTriangle size={12} /> Com Defeito
                                                    </span>
                                                    {item.preventiveScheduled && (
                                                        <span className="bg-purple-50 text-purple-700 text-[11px] px-2 py-0.5 rounded font-bold border border-purple-200">
                                                            + Preventiva Agendada
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="bg-gray-50 p-3 rounded-lg text-sm text-gray-700 space-y-2 border border-gray-100 flex-1">
                                                <div className="flex justify-between items-center text-xs">
                                                    <span>
                                                        <span className="font-bold text-gray-500">Parada:</span>{' '}
                                                        {item.returnDate ? formatDateBR(item.returnDate) : 'Não informada'}
                                                    </span>
                                                    {item.returnDate && (
                                                        <span className="px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded font-bold inline-flex items-center gap-1">
                                                            <Clock size={12} /> {formatElapsed(item.returnDate)}
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs">
                                                    <span className="font-bold text-gray-500">Origem do Equipamento:</span>{' '}
                                                    <span className="text-blue-700 font-semibold">{item.previousLocation || 'Não informada'}</span>
                                                </p>
                                                <div className="pt-2 border-t border-gray-200 text-xs">
                                                    <span className="font-bold text-gray-500 block mb-1">Descrição do Defeito:</span>
                                                    <span className="italic text-gray-700">"{item.defectDescription || 'Sem descrição'}"</span>
                                                </div>
                                                <div className="pt-2 border-t border-gray-200 flex justify-between items-center text-xs">
                                                    <span className="font-bold text-gray-500">Notificação Unidade:</span>
                                                    {item.unitNotified ? (
                                                        <span className="font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-100">
                                                            {item.notificationNumber || 'Registrada'}
                                                        </span>
                                                    ) : (
                                                        <span className="text-gray-400">Não Houve</span>
                                                    )}
                                                </div>
                                                <div className="pt-2 border-t border-gray-200 flex justify-between items-center gap-2 text-xs">
                                                    <span className="font-bold text-gray-500">Req. Serviço (OS):</span>
                                                    {editingOsId === item.id ? (
                                                        <div className="flex items-center gap-1.5">
                                                            <input
                                                                type="text"
                                                                className="input py-1 px-2 text-xs w-32 font-mono uppercase"
                                                                value={editingOsVal}
                                                                onChange={(e) => setEditingOsVal(e.target.value)}
                                                                placeholder="Nº da OS"
                                                                autoFocus
                                                            />
                                                            <button type="button" onClick={() => handleSaveOsNumber(item.id)}
                                                                className="p-1.5 bg-emerald-600 text-white rounded hover:bg-emerald-700" title="Salvar OS">
                                                                <CheckCircle size={14} />
                                                            </button>
                                                            <button type="button" onClick={() => setEditingOsId(null)}
                                                                className="p-1.5 bg-gray-200 text-gray-600 rounded hover:bg-gray-300" title="Cancelar">
                                                                <X size={14} />
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <div className="flex items-center gap-1.5">
                                                            {item.serviceRequestNumber ? (
                                                                <span className="font-mono font-bold text-blue-800 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                                                                    {item.serviceRequestNumber}
                                                                </span>
                                                            ) : (
                                                                <span className="text-gray-400">Não informada</span>
                                                            )}
                                                            {onUpdateServiceRequest && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => { setEditingOsId(item.id); setEditingOsVal(item.serviceRequestNumber || ''); }}
                                                                    className="text-blue-600 hover:text-blue-800 p-1 rounded hover:bg-blue-50"
                                                                    title="Informar/Editar Nº OS"
                                                                >
                                                                    <Edit size={13} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => openCorrReturnModal(item)}
                                                className="w-full mt-4 h-[44px] bg-orange-600 text-white rounded-lg text-sm font-bold hover:bg-orange-700 flex items-center justify-center shadow-orange-100 shadow-lg transition-colors"
                                            >
                                                <Wrench size={16} className="mr-2" /> REGISTRAR RETORNO DA MANUTENÇÃO
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="p-12 text-center text-gray-400 border-2 border-dashed border-gray-200 rounded-xl flex flex-col items-center">
                                    <CheckCircle size={48} className="mb-3 opacity-20 text-green-500" />
                                    <p className="text-lg">Nenhum equipamento em manutenção corretiva.</p>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Sub-aba 2: Histórico de Corretivas */}
                    {corrTab === 'historico' && (
                        <div className="overflow-x-auto">
                            {loadingCorrHistory ? (
                                <div className="p-12 text-center text-gray-400">Carregando histórico de corretivas...</div>
                            ) : (
                                <table className="w-full text-left">
                                    <thead className="bg-gray-50 border-b border-gray-100">
                                        <tr>
                                            <th className="p-4 text-xs font-bold text-gray-500 uppercase">Data Retorno</th>
                                            <th className="p-4 text-xs font-bold text-gray-500 uppercase">Equipamento</th>
                                            <th className="p-4 text-xs font-bold text-gray-500 uppercase">Devolvido por (Técnico)</th>
                                            <th className="p-4 text-xs font-bold text-gray-500 uppercase">Recebido por (CEIC)</th>
                                            <th className="p-4 text-xs font-bold text-gray-500 uppercase">Observações / Reparo</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 bg-white">
                                        {filteredCorrHistory.length > 0 ? filteredCorrHistory.map((row, idx) => {
                                            const eq = equipmentById.get(String(row.equipamento_id));
                                            return (
                                                <tr key={row.id || idx} className="hover:bg-gray-50 transition-colors">
                                                    <td className="p-4 text-xs text-gray-600 whitespace-nowrap">
                                                        {formatDateBR(row.created_at || row.data_retorno, true)}
                                                    </td>
                                                    <td className="p-4">
                                                        <span className="font-mono font-bold text-gray-800 block">{eq?.tag || row.equipamento_id || '-'}</span>
                                                        <span className="text-xs font-semibold text-gray-600 block">{eq?.type || '-'}</span>
                                                        <span className="text-xs text-gray-400">{eq?.model || '-'}</span>
                                                    </td>
                                                    <td className="p-4 text-xs text-gray-700 font-medium">{row.returner || '-'}</td>
                                                    <td className="p-4 text-xs text-gray-700">
                                                        <span className="font-medium">{row.receiver || '-'}</span>
                                                        {row.badge && <span className="text-gray-400 ml-1">({row.badge})</span>}
                                                    </td>
                                                    <td className="p-4 text-xs text-gray-600 max-w-sm">
                                                        {row.maintenance_notes || <span className="text-gray-300">-</span>}
                                                    </td>
                                                </tr>
                                            );
                                        }) : (
                                            <tr>
                                                <td colSpan="5" className="p-12 text-center text-gray-400">
                                                    Nenhum histórico de manutenção corretiva encontrado.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* ================================================================= */}
            {/* MODAIS                                                            */}
            {/* ================================================================= */}

            {/* MODAL 1: ENVIAR PREVENTIVA PARA ENGENHARIA CLÍNICA */}
            {sendModalItem && createPortal(
                <div className="modal-overlay z-[110]">
                    <div className="bg-white p-6 rounded-2xl shadow-2xl max-w-md w-full animate-fade-in border border-blue-100 max-h-[90vh] overflow-y-auto">
                        <div className="flex justify-between items-center mb-4 border-b border-gray-100 pb-3">
                            <h3 className="text-lg font-bold text-blue-700 flex items-center gap-2">
                                <Wrench size={20} /> Enviar p/ Engenharia Clínica
                            </h3>
                            <button type="button" onClick={() => setSendModalItem(null)} className="text-gray-400 hover:text-gray-600">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="bg-blue-50 p-3 rounded-xl border border-blue-100 mb-4 text-sm">
                            <div className="font-mono font-bold text-blue-900">{sendModalItem.tag}</div>
                            <div className="text-xs text-blue-700">{sendModalItem.equipment_type} — {sendModalItem.equipment_model}</div>
                        </div>

                        <form onSubmit={handleConfirmSendToEngineering} className="space-y-4">
                            <div>
                                <label className="label font-bold text-gray-700">Nº da OS / Chamado *</label>
                                <input type="text" className="input font-mono uppercase" value={osNumero}
                                    onChange={(e) => setOsNumero(e.target.value)} placeholder="Ex: OS-2026-0451" required autoFocus />
                            </div>
                            <div>
                                <label className="label font-bold text-gray-700">Entregue por (CEIC) *</label>
                                <input type="text" className="input" value={entreguePor}
                                    onChange={(e) => setEntreguePor(e.target.value)} placeholder="Nome do colaborador da CEIC" required />
                            </div>
                            <div>
                                <label className="label font-bold text-gray-700">Retirado por (Engenharia Clínica) *</label>
                                <input type="text" className="input" value={retiradoPor}
                                    onChange={(e) => setRetiradoPor(e.target.value)} placeholder="Nome do técnico da Engenharia" required />
                            </div>
                            <div>
                                <label className="label font-bold text-gray-700">Observações (Opcional)</label>
                                <textarea className="input text-sm" rows="2" value={sendObs}
                                    onChange={(e) => setSendObs(e.target.value)} placeholder="Acessórios enviados junto, observações..." />
                            </div>
                            <div className="flex gap-3 pt-2">
                                <button type="button" onClick={() => setSendModalItem(null)} className="flex-1 btn-secondary">Voltar</button>
                                <button type="submit" disabled={isProcessingAction} className="flex-1 btn-primary">
                                    {isProcessingAction ? 'Salvando...' : 'Confirmar Envio'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {/* MODAL 2: CONCLUIR PREVENTIVA / RETORNO DA ENGENHARIA */}
            {completeModalItem && createPortal(
                <div className="modal-overlay z-[110]">
                    <div className="bg-white p-6 rounded-2xl shadow-2xl max-w-md w-full animate-fade-in border border-emerald-100 max-h-[90vh] overflow-y-auto">
                        <div className="flex justify-between items-center mb-4 border-b border-gray-100 pb-3">
                            <h3 className="text-lg font-bold text-emerald-700 flex items-center gap-2">
                                <CheckCircle size={20} /> Concluir Preventiva e Liberar
                            </h3>
                            <button type="button" onClick={() => setCompleteModalItem(null)} className="text-gray-400 hover:text-gray-600">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-100 mb-4 text-sm">
                            <div className="font-mono font-bold text-emerald-900">{completeModalItem.tag} — OS: {completeModalItem.os_numero || '-'}</div>
                            <div className="text-xs text-emerald-700">O equipamento voltará automaticamente como <strong>Disponível na CEIC</strong>.</div>
                        </div>

                        <form onSubmit={handleConfirmComplete} className="space-y-4">
                            <div>
                                <label className="label font-bold text-gray-700">Devolvido por (Engenharia Clínica) *</label>
                                <input type="text" className="input" value={devolvidoPor}
                                    onChange={(e) => setDevolvidoPor(e.target.value)} placeholder="Nome do técnico que devolveu" required autoFocus />
                            </div>
                            <div>
                                <label className="label font-bold text-gray-700">Recebido por (CEIC) *</label>
                                <input type="text" className="input" value={recebidoPor}
                                    onChange={(e) => setRecebidoPor(e.target.value)} placeholder="Nome do colaborador da CEIC" required />
                            </div>
                            <div>
                                <label className="label font-bold text-gray-700">Observações Finais / Laudo (Opcional)</label>
                                <textarea className="input text-sm" rows="2" value={completeObs}
                                    onChange={(e) => setCompleteObs(e.target.value)} placeholder="Ex: Calibrado, selo válido até..." />
                            </div>
                            <div className="flex gap-3 pt-2">
                                <button type="button" onClick={() => setCompleteModalItem(null)} className="flex-1 btn-secondary">Voltar</button>
                                <button type="submit" disabled={isProcessingAction} className="flex-1 btn-primary bg-emerald-600 hover:bg-emerald-700">
                                    {isProcessingAction ? 'Salvando...' : 'Concluir e Liberar'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {/* MODAL 3: CANCELAR PREVENTIVA (ADMIN / GESTÃO) */}
            {cancelModalItem && canManagePreventiveSchedule && createPortal(
                <div className="modal-overlay z-[110]">
                    <div className="bg-white p-6 rounded-2xl shadow-2xl max-w-sm w-full animate-fade-in border border-red-100">
                        <div className="flex justify-between items-center mb-4 border-b border-gray-100 pb-3">
                            <h3 className="text-lg font-bold text-red-600 flex items-center gap-2">
                                <XCircle size={20} /> Cancelar Preventiva
                            </h3>
                            <button type="button" onClick={() => setCancelModalItem(null)} className="text-gray-400 hover:text-gray-600">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="bg-red-50 p-3 rounded-xl border border-red-100 mb-4 text-xs text-red-800">
                            <p className="font-bold font-mono text-sm">{cancelModalItem.tag}</p>
                            <p className="mt-1">O alerta de preventiva será removido deste equipamento{cancelModalItem.status === 'segregada' ? ' e ele voltará a ficar Disponível na CEIC' : ''}.</p>
                        </div>

                        <form onSubmit={handleConfirmCancel} className="space-y-4">
                            <div>
                                <label className="label font-bold text-gray-700">Motivo do Cancelamento (Opcional)</label>
                                <textarea className="input text-sm" rows="2" value={cancelReason}
                                    onChange={(e) => setCancelReason(e.target.value)} placeholder="Ex: TAG lançada por engano, preventiva adiada..." autoFocus />
                            </div>
                            <div className="flex gap-3">
                                <button type="button" onClick={() => setCancelModalItem(null)} className="flex-1 btn-secondary">Voltar</button>
                                <button type="submit" disabled={isProcessingAction} className="flex-1 btn-primary bg-red-600 hover:bg-red-700">
                                    {isProcessingAction ? 'Cancelando...' : 'Confirmar'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {/* MODAL 4: RETORNO DE MANUTENÇÃO CORRETIVA */}
            {corrReturnModalItem && createPortal(
                <div className="modal-overlay z-[110]">
                    <div className="bg-white p-6 rounded-2xl shadow-2xl max-w-md w-full animate-fade-in max-h-[90vh] overflow-y-auto border border-orange-100">
                        <div className="flex justify-between items-center mb-4 border-b border-gray-100 pb-3">
                            <h3 className="text-lg font-bold text-orange-600 flex items-center gap-2">
                                <Wrench size={20} /> Retorno de Manutenção Corretiva
                            </h3>
                            <button type="button" onClick={() => setCorrReturnModalItem(null)} className="text-gray-400 hover:text-gray-600">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="bg-orange-50 p-3 rounded-xl mb-4 text-sm text-orange-900 border border-orange-100">
                            <p className="font-mono font-bold text-base">{corrReturnModalItem.tag}</p>
                            <p className="text-xs text-orange-700">{corrReturnModalItem.type} — {corrReturnModalItem.model}</p>
                        </div>

                        {corrReturnModalItem.preventiveScheduled && (
                            <div className="bg-purple-50 border border-purple-200 text-purple-900 p-3 rounded-xl mb-4 text-xs flex items-start gap-2">
                                <AlertTriangle size={16} className="text-purple-600 shrink-0 mt-0.5" />
                                <span>
                                    <strong>Atenção:</strong> este equipamento possui <strong>Preventiva Agendada</strong>. Ao confirmar o retorno da corretiva, ele será retido automaticamente em <strong>Ag. Preventiva (Segregadas CEIC)</strong>.
                                </span>
                            </div>
                        )}

                        <form onSubmit={handleConfirmCorrReturn} className="space-y-4">
                            <div>
                                <label className="label text-gray-700 font-bold">Quem devolveu? (Técnico/Empresa) *</label>
                                <input className="input" value={corrReturner} onChange={e => setCorrReturner(e.target.value)}
                                    placeholder="Nome do técnico" required autoFocus />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="label text-gray-700 font-bold">Quem recebeu? *</label>
                                    <input className="input" value={corrReceiver} onChange={e => setCorrReceiver(e.target.value)}
                                        placeholder="Seu nome" required />
                                </div>
                                <div>
                                    <label className="label text-gray-700 font-bold">Sua Matrícula *</label>
                                    <input className="input" value={corrBadge} onChange={e => setCorrBadge(e.target.value)}
                                        placeholder="Ex: 12345" required />
                                </div>
                            </div>
                            <div>
                                <label className="label text-gray-700 font-bold">Observações (Opcional)</label>
                                <textarea className="input text-sm" rows="3" value={corrNotes} onChange={e => setCorrNotes(e.target.value)}
                                    placeholder="Detalhes do reparo efetuado, peças substituídas..." />
                            </div>
                            <div className="flex gap-3 pt-2">
                                <button type="button" onClick={() => setCorrReturnModalItem(null)} className="flex-1 btn-secondary">Cancelar</button>
                                <button type="submit" disabled={isSavingCorrReturn}
                                    className="flex-[2] btn-primary bg-orange-600 hover:bg-orange-700 shadow-lg shadow-orange-200">
                                    {isSavingCorrReturn ? 'Salvando...' : 'Confirmar Retorno'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default EngenhariaClinicaView;
