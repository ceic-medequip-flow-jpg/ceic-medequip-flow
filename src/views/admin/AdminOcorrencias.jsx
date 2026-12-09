import { useState, useEffect, useMemo } from 'react';
import {
    AlertTriangle, CheckCircle, List, X, Edit, Calendar, Search, FileText, ChevronDown, ChevronUp
} from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { normLower, normUpper } from '../../utils/helpers';

const formatDateOnly = (iso) => {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('pt-BR');
};

const formatTimeOnly = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
};

const formatDateTimeFull = (iso) => {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleString('pt-BR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
    });
};

export const AdminOcorrencias = ({
    inventory = [],
    userProfile,
    onUpdateNotification,
    onUpdateServiceRequest,
    onUpdatePatientDamage,
    showNotification
}) => {
    const [editingKey, setEditingKey] = useState(null);
    const [notifNumber, setNotifNumber] = useState('');

    const [editingReqKey, setEditingReqKey] = useState(null);
    const [reqNum, setReqNum] = useState('');

    const [savingKey, setSavingKey] = useState(null);
    const [expandedDefects, setExpandedDefects] = useState({});

    // Filtros no topo
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [searchTerm, setSearchTerm] = useState('');
    const [scopeMode, setScopeMode] = useState('active'); // 'active' | 'all'

    // Dados da tabela dedicada ceic_ocorrencias + fallback de logs para legados
    const [dbOccurrences, setDbOccurrences] = useState([]);
    const [tableMissing, setTableMissing] = useState(false);
    const [defectLogs, setDefectLogs] = useState([]);
    const [loadingData, setLoadingData] = useState(true);

    const fetchOccurrencesData = async () => {
        setLoadingData(true);
        try {
            const [occRes, logRes] = await Promise.allSettled([
                supabase
                    .from('ceic_ocorrencias')
                    .select('*')
                    .order('relatado_em', { ascending: false }),
                supabase
                    .from('log_movimentacao_equipamentos')
                    .select('*')
                    .order('data_transferencia', { ascending: false })
                    .limit(1000)
            ]);

            if (occRes.status === 'fulfilled') {
                const { data, error } = occRes.value;
                if (error) {
                    const msg = `${error.code || ''} ${error.message || ''}`.toLowerCase();
                    if (msg.includes('42p01') || msg.includes('pgrst205') || msg.includes('ceic_ocorrencias')) {
                        setTableMissing(true);
                    } else {
                        console.error('Erro ao carregar ceic_ocorrencias:', error);
                    }
                    setDbOccurrences([]);
                } else {
                    setTableMissing(false);
                    setDbOccurrences(data || []);
                }
            }

            if (logRes.status === 'fulfilled' && !logRes.value.error && Array.isArray(logRes.value.data)) {
                const filteredLogs = logRes.value.data.filter(log => {
                    const dest = normUpper(log.setor_destino);
                    return dest.includes('ENGENHARIA') || dest.includes('MANUTEN') || Boolean(log.observacoes && String(log.observacoes).trim());
                });
                setDefectLogs(filteredLogs);
            }
        } catch (err) {
            console.error('Erro ao carregar dados de ocorrências:', err);
        } finally {
            setLoadingData(false);
        }
    };

    useEffect(() => {
        fetchOccurrencesData();

        const channel = supabase
            .channel('ceic_ocorrencias_realtime')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'ceic_ocorrencias' }, () => {
                fetchOccurrencesData();
            })
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, []);

    // Mapas auxiliares
    const latestDefectLogByEquipId = useMemo(() => {
        const map = new Map();
        defectLogs.forEach(log => {
            const key = String(log.equipamento_id);
            if (!map.has(key)) map.set(key, log);
        });
        return map;
    }, [defectLogs]);

    const equipById = useMemo(() => {
        const map = new Map();
        (inventory || []).forEach(eq => map.set(String(eq.id), eq));
        return map;
    }, [inventory]);

    // Consolida registros da tabela ceic_ocorrencias + eventuais equipamentos legados já em maintenance sem linha ainda
    const allOccurrences = useMemo(() => {
        const normalizedFromDb = dbOccurrences.map(occ => {
            const eq = equipById.get(String(occ.equipamento_id));
            const isActive = occ.status === 'ativa';
            return {
                rowKey: `occ-${occ.id}`,
                occId: occ.id,
                isLegacyFallback: false,
                isActive,
                equipamentoId: occ.equipamento_id,
                tag: normUpper(occ.tag || eq?.tag || ''),
                type: occ.equipment_type || eq?.type || '-',
                model: occ.equipment_model || eq?.model || '-',
                reportedAt: occ.relatado_em || occ.created_at || null,
                concludedAt: occ.concluido_em || null,
                originSector: occ.setor_origem || 'Não informada',
                defectDescription: occ.defeito_relatado || 'Sem descrição',
                unitNotified: Boolean(occ.unidade_notificada || occ.numero_notificacao),
                notificationNumber: occ.numero_notificacao || null,
                serviceRequestNumber: occ.os_numero || null,
                patientDamage: Boolean(occ.dano_paciente),
                returnSummary: occ.concluido_em
                    ? `${occ.devolvido_por || '-'} ➔ ${occ.recebido_por || '-'}`
                    : null
            };
        });

        // Verifica se há equipamentos atualmente em 'maintenance' que entraram antes da tabela ceic_ocorrencias existir
        const activeEquipIdsInDb = new Set(
            normalizedFromDb.filter(r => r.isActive).map(r => String(r.equipamentoId))
        );

        const legacyActiveRows = (inventory || [])
            .filter(i => i.status === 'maintenance' && !activeEquipIdsInDb.has(String(i.id)))
            .map(item => {
                const latestLog = latestDefectLogByEquipId.get(String(item.id));
                const reportedAt = item.returnDate || latestLog?.data_transferencia || item.updated_at || null;
                return {
                    rowKey: `legacy-${item.id}`,
                    occId: null,
                    isLegacyFallback: true,
                    isActive: true,
                    equipamentoId: String(item.id),
                    tag: item.tag,
                    type: item.type || '-',
                    model: item.model || '-',
                    reportedAt,
                    concludedAt: null,
                    originSector: item.previousLocation || latestLog?.setor_origem || 'Não informada',
                    defectDescription: item.defectDescription || latestLog?.observacoes || 'Sem descrição',
                    unitNotified: Boolean(item.unitNotified || item.notificationNumber),
                    notificationNumber: item.notificationNumber || null,
                    serviceRequestNumber: item.serviceRequestNumber || null,
                    patientDamage: Boolean(item.patientDamage),
                    returnSummary: null
                };
            });

        const combined = [...normalizedFromDb, ...legacyActiveRows].sort(
            (a, b) => new Date(b.reportedAt || 0).getTime() - new Date(a.reportedAt || 0).getTime()
        );

        // Calcula contagem de reincidência por TAG (1ª, 2ª, 3ª ocorrência) em ordem cronológica
        const byTagAsc = new Map();
        [...combined]
            .sort((a, b) => new Date(a.reportedAt || 0).getTime() - new Date(b.reportedAt || 0).getTime())
            .forEach(row => {
                const list = byTagAsc.get(row.tag) || [];
                list.push(row.rowKey);
                byTagAsc.set(row.tag, list);
            });

        const enriched = combined.map(row => {
            const seqList = byTagAsc.get(row.tag) || [row.rowKey];
            return {
                ...row,
                occurrenceSeq: seqList.indexOf(row.rowKey) + 1,
                totalOccurrencesForTag: seqList.length
            };
        });

        if (scopeMode === 'active') {
            return enriched.filter(r => r.isActive);
        }
        return enriched;
    }, [dbOccurrences, inventory, equipById, latestDefectLogByEquipId, scopeMode]);

    // Aplica filtros de data e busca
    const filteredOccurrences = useMemo(() => {
        return allOccurrences.filter(item => {
            if (startDate) {
                if (!item.reportedAt) return false;
                const startMs = new Date(`${startDate}T00:00:00`).getTime();
                if (new Date(item.reportedAt).getTime() < startMs) return false;
            }
            if (endDate) {
                if (!item.reportedAt) return false;
                const endMs = new Date(`${endDate}T23:59:59`).getTime();
                if (new Date(item.reportedAt).getTime() > endMs) return false;
            }
            if (searchTerm.trim()) {
                const q = normLower(searchTerm);
                const hay = normLower(`${item.tag} ${item.type || ''} ${item.model || ''} ${item.originSector || ''} ${item.defectDescription || ''} ${item.notificationNumber || ''} ${item.serviceRequestNumber || ''}`);
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [allOccurrences, startDate, endDate, searchTerm]);

    const total = filteredOccurrences.length;
    const withDamage = filteredOccurrences.filter(i => i.patientDamage).length;
    const notified = filteredOccurrences.filter(i => i.unitNotified || i.notificationNumber).length;
    const withOs = filteredOccurrences.filter(i => i.serviceRequestNumber).length;

    const toggleDefectExpand = (rowKey) => {
        setExpandedDefects(prev => ({ ...prev, [rowKey]: !prev[rowKey] }));
    };

    // Salva alteração diretamente na ocorrência específica (cria registro em ceic_ocorrencias se for legado)
    const upsertOccurrenceField = async (item, patch) => {
        const nowIso = new Date().toISOString();

        if (!tableMissing) {
            if (item.occId) {
                const { error } = await supabase
                    .from('ceic_ocorrencias')
                    .update({ ...patch, updated_at: nowIso })
                    .eq('id', item.occId);
                if (error) throw error;
            } else {
                const { error } = await supabase
                    .from('ceic_ocorrencias')
                    .insert([{
                        equipamento_id: String(item.equipamentoId),
                        tag: normUpper(item.tag),
                        equipment_type: item.type || null,
                        equipment_model: item.model || null,
                        setor_origem: item.originSector || 'Não informada',
                        defeito_relatado: item.defectDescription || null,
                        unidade_notificada: patch.unidade_notificada !== undefined ? patch.unidade_notificada : item.unitNotified,
                        numero_notificacao: patch.numero_notificacao !== undefined ? patch.numero_notificacao : item.notificationNumber,
                        os_numero: patch.os_numero !== undefined ? patch.os_numero : item.serviceRequestNumber,
                        dano_paciente: patch.dano_paciente !== undefined ? patch.dano_paciente : item.patientDamage,
                        status: item.isActive ? 'ativa' : 'concluida',
                        relatado_em: item.reportedAt || nowIso,
                        relatado_por: userProfile?.name || userProfile?.login || 'Gestão CEIC',
                        updated_at: nowIso
                    }]);
                if (error) throw error;
            }
        }
    };

    const handleSaveNotification = async (item) => {
        const cleanVal = String(notifNumber || '').trim();
        setSavingKey(`notif-${item.rowKey}`);
        try {
            await upsertOccurrenceField(item, {
                unidade_notificada: cleanVal.length > 0,
                numero_notificacao: cleanVal || null
            });
            if (item.isActive && onUpdateNotification) {
                await onUpdateNotification(item.equipamentoId, cleanVal);
            }
            setEditingKey(null);
            await fetchOccurrencesData();
            showNotification?.('success', 'Nº de Notificação salvo com sucesso!');
        } catch (err) {
            console.error('Erro ao salvar notificação:', err);
            showNotification?.('error', `Erro ao salvar notificação: ${err.message}`);
        } finally {
            setSavingKey(null);
        }
    };

    const handleSaveServiceRequest = async (item) => {
        const cleanVal = String(reqNum || '').trim().toUpperCase();
        setSavingKey(`os-${item.rowKey}`);
        try {
            await upsertOccurrenceField(item, {
                os_numero: cleanVal || null
            });
            if (item.isActive && onUpdateServiceRequest) {
                await onUpdateServiceRequest(item.equipamentoId, cleanVal);
            }
            setEditingReqKey(null);
            await fetchOccurrencesData();
            showNotification?.('success', 'Requisição de Serviço (OS) salva com sucesso!');
        } catch (err) {
            console.error('Erro ao salvar OS:', err);
            showNotification?.('error', `Erro ao salvar OS: ${err.message}`);
        } finally {
            setSavingKey(null);
        }
    };

    const handleToggleDamage = async (item) => {
        const nextVal = !item.patientDamage;
        setSavingKey(`dmg-${item.rowKey}`);
        try {
            await upsertOccurrenceField(item, {
                dano_paciente: nextVal
            });
            if (item.isActive && onUpdatePatientDamage) {
                await onUpdatePatientDamage(item.equipamentoId, nextVal);
            }
            await fetchOccurrencesData();
            showNotification?.('success', `Dano ao paciente atualizado para: ${nextVal ? 'SIM' : 'NÃO'}`);
        } catch (err) {
            console.error('Erro ao atualizar dano:', err);
            showNotification?.('error', `Erro ao atualizar dano: ${err.message}`);
        } finally {
            setSavingKey(null);
        }
    };

    const handleExportExcel = () => {
        if (filteredOccurrences.length === 0) return;
        const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const headers = [
            'DATA_HORA_RELATO',
            'DATA_CONCLUSAO',
            'TAG',
            'OCORRENCIA_NUM',
            'TIPO',
            'MODELO',
            'SETOR_ORIGEM',
            'DEFEITO_RELATADO',
            'NUM_NOTIFICACAO',
            'REQ_SERVICO_OS',
            'DANO_PACIENTE',
            'SITUACAO'
        ];
        const rows = filteredOccurrences.map(item => [
            formatDateTimeFull(item.reportedAt),
            item.concludedAt ? formatDateTimeFull(item.concludedAt) : '-',
            item.tag,
            `${item.occurrenceSeq}ª de ${item.totalOccurrencesForTag}`,
            item.type || '-',
            item.model || '-',
            item.originSector || '-',
            item.defectDescription || '-',
            item.notificationNumber || (item.unitNotified ? 'Registrada' : 'Não houve'),
            item.serviceRequestNumber || 'Pendente',
            item.patientDamage ? 'SIM' : 'NÃO',
            item.isActive ? 'Ativa em Manutenção' : 'Concluída'
        ].map(esc).join(';'));

        const csv = [headers.join(';'), ...rows].join('\n');
        const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        const periodSuffix = startDate || endDate ? `_${startDate || 'inicio'}_a_${endDate || 'hoje'}` : '';
        link.download = `ocorrencias_danos_ceic${periodSuffix}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const hasFilters = Boolean(startDate || endDate || searchTerm.trim());

    return (
        <div className="space-y-6 pb-20 animate-fade-in w-full">
            {/* Cabeçalho + Exportação */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                        <AlertTriangle className="text-red-600" /> Gestão de Ocorrências e Danos
                    </h2>
                    <p className="text-sm text-gray-500 mt-1">
                        Registro individual por ocorrência com histórico independente de Notificações, OS e Danos ao Paciente.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex bg-gray-100 p-1 rounded-xl border border-gray-200">
                        <button
                            type="button"
                            onClick={() => setScopeMode('active')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${scopeMode === 'active' ? 'bg-white text-red-700 shadow-sm' : 'text-gray-600 hover:text-gray-800'}`}
                        >
                            Ativas em Manutenção
                        </button>
                        <button
                            type="button"
                            onClick={() => setScopeMode('all')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${scopeMode === 'all' ? 'bg-white text-purple-700 shadow-sm' : 'text-gray-600 hover:text-gray-800'}`}
                        >
                            Ativas + Histórico
                        </button>
                    </div>
                    <button
                        type="button"
                        onClick={handleExportExcel}
                        disabled={filteredOccurrences.length === 0}
                        className="h-[38px] px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-sm transition-colors"
                    >
                        <FileText size={16} /> Exportar Excel
                    </button>
                </div>
            </div>

            {/* Aviso caso ceic_ocorrencias ainda não tenha sido criada no Supabase */}
            {tableMissing && (
                <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-4 text-amber-900 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                        <AlertTriangle className="text-amber-600 shrink-0 mt-0.5" size={22} />
                        <div className="text-sm">
                            <p className="font-bold">Tabela <code>ceic_ocorrencias</code> ainda não criada no Supabase</p>
                            <p className="text-xs mt-0.5">Execute o script SQL no SQL Editor do Supabase para habilitar o histórico independente de múltiplas ocorrências por equipamento.</p>
                        </div>
                    </div>
                    <button type="button" onClick={fetchOccurrencesData}
                        className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg transition-colors shrink-0">
                        Recarregar
                    </button>
                </div>
            )}

            {/* Barra de Filtro por Período + Busca */}
            <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 flex flex-col lg:flex-row items-stretch lg:items-end gap-3">
                <div className="flex-1 min-w-[220px]">
                    <label className="label text-xs font-bold text-gray-500 uppercase">Buscar Ocorrência</label>
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 z-20 pointer-events-none" size={16} />
                        <input
                            type="text"
                            className="input pl-9 py-2 text-sm"
                            placeholder="TAG, equipamento, setor, defeito, notificação ou OS..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-3 lg:w-auto">
                    <div>
                        <label className="label text-xs font-bold text-gray-500 uppercase flex items-center gap-1">
                            <Calendar size={12} /> Data Inicial
                        </label>
                        <input type="date" className="input py-2 text-sm" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                    </div>
                    <div>
                        <label className="label text-xs font-bold text-gray-500 uppercase flex items-center gap-1">
                            <Calendar size={12} /> Data Final
                        </label>
                        <input type="date" className="input py-2 text-sm" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                    </div>
                </div>
                {hasFilters && (
                    <button
                        type="button"
                        onClick={() => { setStartDate(''); setEndDate(''); setSearchTerm(''); }}
                        className="h-[42px] px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition-colors whitespace-nowrap"
                    >
                        Limpar Filtros
                    </button>
                )}
            </div>

            {/* KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 border-l-4 border-l-orange-500">
                    <p className="text-xs font-bold text-gray-500 uppercase">{scopeMode === 'active' ? 'Ocorrências Ativas' : 'Total no Período'}</p>
                    <p className="text-3xl font-black text-gray-800 mt-1">{total}</p>
                </div>
                <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 border-l-4 border-l-red-500">
                    <p className="text-xs font-bold text-gray-500 uppercase">Dano ao Paciente Relatado</p>
                    <p className="text-3xl font-black text-red-600 mt-1">{withDamage}</p>
                </div>
                <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 border-l-4 border-l-purple-500">
                    <p className="text-xs font-bold text-gray-500 uppercase">Notificados no Sistema</p>
                    <p className="text-3xl font-black text-purple-600 mt-1">{notified}</p>
                </div>
                <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 border-l-4 border-l-blue-500">
                    <p className="text-xs font-bold text-gray-500 uppercase">Com OS Registrada</p>
                    <p className="text-3xl font-black text-blue-600 mt-1">{withOs}</p>
                </div>
            </div>

            {/* Card da Tabela em Largura Total */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden w-full">
                <div className="p-4 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold text-gray-700 flex items-center gap-2">
                        <List size={18} />
                        {scopeMode === 'active' ? 'Relatório de Quebras e Avarias (Ativas)' : 'Relatório Completo de Ocorrências (Ativas + Histórico)'}
                    </h3>
                    <div className="flex items-center gap-2">
                        {loadingData && <span className="text-xs text-gray-400">Carregando...</span>}
                        <span className="text-xs text-gray-600 bg-gray-200 px-2.5 py-1 rounded-full font-bold">
                            {total} Registro(s)
                        </span>
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-white border-b border-gray-200">
                            <tr>
                                <th className="p-4 font-bold text-gray-500 uppercase text-xs whitespace-nowrap">Data / Hora Relato</th>
                                <th className="p-4 font-bold text-gray-500 uppercase text-xs whitespace-nowrap">Equipamento</th>
                                <th className="p-4 font-bold text-gray-500 uppercase text-xs whitespace-nowrap">Setor de Origem</th>
                                <th className="p-4 font-bold text-gray-500 uppercase text-xs min-w-[280px]">Defeito Relatado na Triagem</th>
                                <th className="p-4 font-bold text-gray-500 uppercase text-xs whitespace-nowrap w-52">Nº Notificação</th>
                                <th className="p-4 font-bold text-gray-500 uppercase text-xs whitespace-nowrap w-52">Req. Serviço (OS)</th>
                                <th className="p-4 font-bold text-gray-500 uppercase text-xs whitespace-nowrap text-center">Dano?</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 bg-white">
                            {filteredOccurrences.length > 0 ? filteredOccurrences.map(item => {
                                const isExpanded = Boolean(expandedDefects[item.rowKey]);
                                const isLongDefect = String(item.defectDescription || '').length > 110;

                                return (
                                    <tr key={item.rowKey} className={`hover:bg-gray-50 transition-colors align-top ${!item.isActive ? 'bg-gray-50/40' : ''}`}>
                                        {/* Data/Hora do recebimento com defeito */}
                                        <td className="p-4 text-gray-700 font-semibold whitespace-nowrap">
                                            <div>{formatDateOnly(item.reportedAt)}</div>
                                            {item.reportedAt && (
                                                <span className="block text-xs text-gray-400 font-normal">
                                                    {formatTimeOnly(item.reportedAt)}
                                                </span>
                                            )}
                                            {!item.isActive ? (
                                                <span className="inline-block mt-1 text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded">
                                                    Concluída {item.concludedAt ? `(${formatDateOnly(item.concludedAt)})` : ''}
                                                </span>
                                            ) : (
                                                <span className="inline-block mt-1 text-[10px] font-bold bg-orange-100 text-orange-800 border border-orange-200 px-1.5 py-0.5 rounded">
                                                    Em Manutenção
                                                </span>
                                            )}
                                        </td>

                                        {/* Equipamento + Badge de Reincidência */}
                                        <td className="p-4 whitespace-nowrap">
                                            <div className="flex items-center gap-1.5">
                                                <span className="font-mono font-bold text-gray-800 text-sm">{item.tag}</span>
                                                {item.totalOccurrencesForTag > 1 && (
                                                    <span className="text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded-full"
                                                        title={`Este equipamento possui ${item.totalOccurrencesForTag} ocorrências registradas`}>
                                                        {item.occurrenceSeq}ª ocorr.
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-xs font-bold text-gray-600">{item.type}</div>
                                            {item.model && <div className="text-[11px] text-gray-400">{item.model}</div>}
                                        </td>

                                        {/* Setor de Origem */}
                                        <td className="p-4 font-bold text-blue-700 whitespace-nowrap">
                                            {item.originSector}
                                        </td>

                                        {/* Defeito Relatado — até 3 linhas + expandir ao clicar */}
                                        <td className="p-4 text-gray-700 max-w-md">
                                            <div
                                                onClick={() => toggleDefectExpand(item.rowKey)}
                                                className="cursor-pointer group rounded-lg p-1.5 -m-1.5 hover:bg-orange-50/60 transition-colors"
                                                title={isExpanded ? 'Clique para recolher' : 'Clique para ver o texto completo'}
                                            >
                                                <p className={`italic text-sm leading-snug break-words whitespace-pre-wrap ${isExpanded ? '' : 'line-clamp-3'}`}>
                                                    "{item.defectDescription || 'Sem descrição'}"
                                                </p>
                                                {isLongDefect && (
                                                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 group-hover:text-blue-800 mt-1">
                                                        {isExpanded ? (
                                                            <><ChevronUp size={13} /> Recolher texto</>
                                                        ) : (
                                                            <><ChevronDown size={13} /> Ver texto completo</>
                                                        )}
                                                    </span>
                                                )}
                                            </div>
                                        </td>

                                        {/* Nº Notificação (por ocorrência individual) */}
                                        <td className="p-4">
                                            {editingKey === item.rowKey ? (
                                                <div className="flex items-center gap-1.5 animate-fade-in">
                                                    <input
                                                        type="text"
                                                        className="input py-1.5 px-2 text-xs w-32 border-gray-300 focus:border-purple-500"
                                                        value={notifNumber}
                                                        onChange={(e) => setNotifNumber(e.target.value)}
                                                        onKeyDown={(e) => { if (e.key === 'Enter') handleSaveNotification(item); }}
                                                        placeholder="Nº Notificação"
                                                        autoFocus
                                                    />
                                                    <button
                                                        type="button"
                                                        disabled={savingKey === `notif-${item.rowKey}`}
                                                        onClick={() => handleSaveNotification(item)}
                                                        className="p-1.5 bg-green-100 text-green-700 rounded-lg hover:bg-green-200 transition-colors disabled:opacity-50"
                                                        title="Salvar"
                                                    >
                                                        <CheckCircle size={16} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditingKey(null)}
                                                        className="p-1.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                                                        title="Cancelar"
                                                    >
                                                        <X size={16} />
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="flex items-center justify-between gap-2">
                                                    <div>
                                                        {item.notificationNumber ? (
                                                            <span className="bg-purple-100 text-purple-800 text-xs font-mono font-bold px-2.5 py-1 rounded border border-purple-200 inline-block">
                                                                {item.notificationNumber}
                                                            </span>
                                                        ) : item.unitNotified ? (
                                                            <span className="bg-purple-50 text-purple-700 text-xs font-bold px-2 py-1 rounded border border-purple-200 inline-block">
                                                                Registrada
                                                            </span>
                                                        ) : (
                                                            <span className="text-gray-400 text-xs">Não houve</span>
                                                        )}
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setEditingKey(item.rowKey);
                                                            setNotifNumber(item.notificationNumber || '');
                                                        }}
                                                        className="p-1.5 text-purple-600 bg-purple-50 hover:bg-purple-100 rounded-lg transition-colors border border-purple-100 shrink-0"
                                                        title="Editar/Adicionar Notificação desta ocorrência"
                                                    >
                                                        <Edit size={15} />
                                                    </button>
                                                </div>
                                            )}
                                        </td>

                                        {/* Req. Serviço / OS (por ocorrência individual) */}
                                        <td className="p-4">
                                            {editingReqKey === item.rowKey ? (
                                                <div className="flex items-center gap-1.5 animate-fade-in">
                                                    <input
                                                        type="text"
                                                        className="input py-1.5 px-2 text-xs w-32 font-mono uppercase border-gray-300 focus:border-blue-500"
                                                        value={reqNum}
                                                        onChange={(e) => setReqNum(e.target.value)}
                                                        onKeyDown={(e) => { if (e.key === 'Enter') handleSaveServiceRequest(item); }}
                                                        placeholder="Nº OS"
                                                        autoFocus
                                                    />
                                                    <button
                                                        type="button"
                                                        disabled={savingKey === `os-${item.rowKey}`}
                                                        onClick={() => handleSaveServiceRequest(item)}
                                                        className="p-1.5 bg-green-100 text-green-700 rounded-lg hover:bg-green-200 transition-colors disabled:opacity-50"
                                                        title="Salvar"
                                                    >
                                                        <CheckCircle size={16} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditingReqKey(null)}
                                                        className="p-1.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                                                        title="Cancelar"
                                                    >
                                                        <X size={16} />
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="flex items-center justify-between gap-2">
                                                    <div>
                                                        {item.serviceRequestNumber ? (
                                                            <span className="bg-blue-100 text-blue-800 text-xs font-mono font-bold px-2.5 py-1 rounded border border-blue-200 inline-block">
                                                                {item.serviceRequestNumber}
                                                            </span>
                                                        ) : (
                                                            <span className="text-gray-400 text-xs">Pendente</span>
                                                        )}
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setEditingReqKey(item.rowKey);
                                                            setReqNum(item.serviceRequestNumber || '');
                                                        }}
                                                        className="p-1.5 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors border border-blue-100 shrink-0"
                                                        title="Editar/Adicionar OS desta ocorrência"
                                                    >
                                                        <Edit size={15} />
                                                    </button>
                                                </div>
                                            )}
                                        </td>

                                        {/* Dano? (Editável por ocorrência individual) */}
                                        <td className="p-4 text-center">
                                            <button
                                                type="button"
                                                disabled={savingKey === `dmg-${item.rowKey}`}
                                                onClick={() => handleToggleDamage(item)}
                                                title="Clique para alterar Dano ao Paciente (SIM / NÃO)"
                                                className={`inline-flex items-center justify-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg border transition-all cursor-pointer shadow-sm ${
                                                    item.patientDamage
                                                        ? 'bg-red-100 text-red-800 border-red-300 hover:bg-red-200'
                                                        : 'bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200'
                                                }`}
                                            >
                                                {item.patientDamage ? (
                                                    <><AlertTriangle size={13} /> SIM</>
                                                ) : (
                                                    <span>NÃO</span>
                                                )}
                                                <Edit size={11} className="ml-0.5 opacity-60" />
                                            </button>
                                        </td>
                                    </tr>
                                );
                            }) : (
                                <tr>
                                    <td colSpan="7" className="p-12 text-center text-gray-500">
                                        <CheckCircle size={48} className="mx-auto mb-3 opacity-20 text-green-500" />
                                        Nenhuma ocorrência encontrada para os filtros selecionados.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default AdminOcorrencias;
