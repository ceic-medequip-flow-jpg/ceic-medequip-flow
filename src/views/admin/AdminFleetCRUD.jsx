import { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
    User, Clock, Search, PlusCircle, MapPin, X, Database, Edit, Trash2, ArrowRight, Link2,
    ChevronDown, AlertTriangle, Wrench, CalendarClock, ClipboardList, FileText, Printer, CheckCircle, Activity
} from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { normUpper, normLower, splitTagList, mapPedido, formatElapsed } from '../../utils/helpers';
import { StatusBadge } from '../../components/SharedUI';

const STATUS_OPTIONS = [
    { value: '', label: 'Todos os Status' },
    { value: 'available', label: 'Disponível' },
    { value: 'in_use', label: 'Em Uso' },
    { value: 'pickup_requested', label: 'Devolução Solicitada' },
    { value: 'cleaning', label: 'Higienização' },
    { value: 'maintenance', label: 'Manutenção' },
    { value: 'preventive', label: 'Ag. Preventiva' },
    { value: 'backup', label: 'Backup (Restrito)' },
    { value: 'inactive', label: 'Inativo (Baixa)' }
];

const STATUS_LABEL_MAP = {
    available: 'Disponível',
    allocated: 'Em Uso',
    in_use: 'Em Uso',
    pickup_requested: 'Devolução Solicitada',
    cleaning: 'Higienização',
    maintenance: 'Manutenção',
    preventive: 'Ag. Preventiva',
    irregular: 'Irregular',
    backup: 'Backup (Restrito)',
    inactive: 'Inativo (Baixa)',
    inativo: 'Inativo (Baixa)'
};

const PEDIDO_STATUS_MAP = {
    pending: 'Pendente',
    in_transfer: 'Em Transferência / Ag. Recebimento',
    approved: 'Em Uso / Entregue',
    delivered: 'Entregue',
    completed: 'Concluído / Devolvido',
    pickup_requested: 'Devolução Solicitada',
    waitlisted: 'Fila de Espera',
    cancelled: 'Cancelado'
};

const formatDurationMs = (ms) => {
    if (ms == null || Number.isNaN(ms) || ms < 0) return '-';
    const totalMins = Math.floor(ms / 60000);
    if (totalMins < 1) return '< 1m';
    const days = Math.floor(totalMins / 1440);
    const hours = Math.floor((totalMins % 1440) / 60);
    const mins = totalMins % 60;
    if (days > 0) return `${days}d ${hours}h ${mins}m`;
    if (hours > 0) return `${hours}h ${mins}m`;
    return `${mins}m`;
};

const formatDateTimeBR = (iso) => {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleString('pt-BR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
    });
};

const formatRespBadge = (raw) => {
    const str = String(raw || '').trim();
    if (!str) return 'SISTEMA';
    if (str.includes('::')) {
        const [badge, name] = str.split('::');
        return name ? `${name} (${badge})` : badge;
    }
    return str;
};

export const AdminFleetCRUD = ({ inventory = [], unidades = [], onAdd, onEdit, onDelete, showNotification, onReturnByTag }) => {
    const [search, setSearch] = useState('');
    const [selectedType, setSelectedType] = useState('');
    const [selectedUnits, setSelectedUnits] = useState([]);
    const [selectedStatus, setSelectedStatus] = useState('');

    // Dropdown multi-seleção de Unidades
    const [isUnitDropdownOpen, setIsUnitDropdownOpen] = useState(false);
    const [unitSearch, setUnitSearch] = useState('');
    const unitDropdownRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (unitDropdownRef.current && !unitDropdownRef.current.contains(e.target)) {
                setIsUnitDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Modais de CRUD & Kits
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isRegroupModalOpen, setIsRegroupModalOpen] = useState(false);
    const [linkingAccessory, setLinkingAccessory] = useState(null);
    const [targetLinkTag, setTargetLinkTag] = useState('');
    const [editingId, setEditingId] = useState(null);

    // Modal da Linha do Tempo / Auditoria Completa
    const [timelineModalItem, setTimelineModalItem] = useState(null);
    const [auditData, setAuditData] = useState({
        movements: [],
        requests: [],
        correctives: [],
        preventives: [],
        occurrences: []
    });
    const [isLoadingTimeline, setIsLoadingTimeline] = useState(false);
    const [auditCategoryFilter, setAuditCategoryFilter] = useState('all');
    const [auditSearch, setAuditSearch] = useState('');
    const [auditStartDate, setAuditStartDate] = useState('');
    const [auditEndDate, setAuditEndDate] = useState('');

    // Mapa auxiliar login -> nome da unidade (quando disponível)
    const unitNameByCode = useMemo(() => {
        const map = new Map();
        (unidades || []).forEach(u => {
            if (u?.login) map.set(normUpper(u.login), u.nome || u.name || u.login);
        });
        return map;
    }, [unidades]);

    // Lista de unidades/locais disponíveis na frota + cadastradas
    const unitOptions = useMemo(() => {
        const counts = new Map();
        (inventory || []).forEach(item => {
            const loc = String(item.location || 'CEIC').trim();
            if (!loc) return;
            counts.set(loc, (counts.get(loc) || 0) + 1);
        });

        return Array.from(counts.entries())
            .map(([loc, count]) => {
                const upperLoc = normUpper(loc);
                const extraName = unitNameByCode.get(upperLoc);
                const displayLabel = extraName && normUpper(extraName) !== upperLoc ? `${loc} - ${extraName}` : loc;
                return { value: loc, label: displayLabel, count };
            })
            .sort((a, b) => a.label.localeCompare(b.label));
    }, [inventory, unitNameByCode]);

    const filteredUnitOptions = useMemo(() => {
        if (!unitSearch.trim()) return unitOptions;
        const q = normLower(unitSearch);
        return unitOptions.filter(opt => normLower(opt.label).includes(q) || normLower(opt.value).includes(q));
    }, [unitOptions, unitSearch]);

    const toggleUnitSelection = (unitValue) => {
        setSelectedUnits(prev =>
            prev.includes(unitValue) ? prev.filter(u => u !== unitValue) : [...prev, unitValue]
        );
    };

    // Busca consolidada de auditoria para um equipamento
    const fetchTimeline = async (equipment) => {
        setTimelineModalItem(equipment);
        setAuditCategoryFilter('all');
        setAuditSearch('');
        setAuditStartDate('');
        setAuditEndDate('');
        setIsLoadingTimeline(true);

        try {
            const cleanTag = normUpper(equipment.tag);

            const [movRes, reqRes, corrRes, prevRes, occRes] = await Promise.allSettled([
                supabase
                    .from('log_movimentacao_equipamentos')
                    .select('*')
                    .eq('equipamento_id', equipment.id)
                    .order('data_transferencia', { ascending: false }),
                supabase
                    .from('pedidos')
                    .select('*')
                    .ilike('equipment_tag', `%${cleanTag}%`)
                    .order('created_at', { ascending: false }),
                supabase
                    .from('historico_manutencao')
                    .select('*')
                    .eq('equipamento_id', equipment.id),
                supabase
                    .from('ceic_preventivas')
                    .select('*')
                    .or(`equipamento_id.eq.${String(equipment.id)},tag.eq.${cleanTag}`)
                    .order('agendado_em', { ascending: false }),
                supabase
                    .from('ceic_ocorrencias')
                    .select('*')
                    .or(`equipamento_id.eq.${String(equipment.id)},tag.eq.${cleanTag}`)
                    .order('relatado_em', { ascending: false })
            ]);

            const movements = movRes.status === 'fulfilled' && !movRes.value.error ? (movRes.value.data || []) : [];
            const rawRequests = reqRes.status === 'fulfilled' && !reqRes.value.error ? (reqRes.value.data || []) : [];
            const requests = rawRequests
                .map(mapPedido)
                .filter(Boolean)
                .filter(r => splitTagList(r.equipmentTag).includes(cleanTag));

            const rawCorrectives = corrRes.status === 'fulfilled' && !corrRes.value.error ? (corrRes.value.data || []) : [];
            const correctives = [...rawCorrectives].sort((a, b) =>
                new Date(b.created_at || b.data_retorno || 0).getTime() - new Date(a.created_at || a.data_retorno || 0).getTime()
            );

            const preventives = prevRes.status === 'fulfilled' && !prevRes.value.error ? (prevRes.value.data || []) : [];
            const occurrences = occRes.status === 'fulfilled' && !occRes.value.error ? (occRes.value.data || []) : [];

            setAuditData({ movements, requests, correctives, preventives, occurrences });
        } catch (err) {
            console.error('Erro ao carregar auditoria do equipamento:', err);
            showNotification?.('error', 'Erro ao carregar linha do tempo: ' + err.message);
        } finally {
            setIsLoadingTimeline(false);
        }
    };

    // Constrói a linha do tempo unificada e enriquecida para auditoria
    const unifiedAuditEvents = useMemo(() => {
        if (!timelineModalItem) return [];
        const events = [];

        // Ordena movimentações cronologicamente (mais antiga -> mais nova) para calcular tempo real em cada setor
        const movAsc = [...auditData.movements].sort(
            (a, b) => new Date(a.data_transferencia).getTime() - new Date(b.data_transferencia).getTime()
        );

        movAsc.forEach((log, idx) => {
            const logTime = new Date(log.data_transferencia).getTime();
            const nextLog = movAsc[idx + 1];
            const isLatestMovement = idx === movAsc.length - 1;
            const stayMs = nextLog
                ? new Date(nextLog.data_transferencia).getTime() - logTime
                : (isLatestMovement ? Date.now() - logTime : null);

            // Tenta cruzar com o pedido correspondente (mesmo MV ou horário próximo +/- 4h)
            const matchedReq = auditData.requests.find(r => {
                const rTime = new Date(r.fulfilledAt || r.timestamp || 0).getTime();
                const nearTime = Math.abs(rTime - logTime) <= 4 * 3600 * 1000;
                const sameMv = log.paciente_mv && r.patient_mv && String(log.paciente_mv).trim() === String(r.patient_mv).trim();
                const sameSector = normUpper(log.setor_destino).includes(normUpper(r.sector)) || normUpper(r.sector).includes(normUpper(log.setor_destino));
                return nearTime && (sameMv || sameSector);
            });

            const hasDefectObs = Boolean(log.observacoes && String(log.observacoes).trim());
            const isMaintenanceDest = normUpper(log.setor_destino).includes('ENGENHARIA') || normUpper(log.setor_destino).includes('MANUTEN');

            events.push({
                id: `mov-${log.id || idx}`,
                category: hasDefectObs || isMaintenanceDest ? 'corretiva' : 'movimentacao',
                secondaryCategory: 'movimentacao',
                timestamp: log.data_transferencia,
                title: isMaintenanceDest ? 'Encaminhado p/ Manutenção / Engenharia' : 'Movimentação / Transferência de Setor',
                origin: log.setor_origem || 'CEIC',
                destination: log.setor_destino || '-',
                durationLabel: stayMs != null ? (isLatestMovement ? `${formatDurationMs(stayMs)} (atual)` : formatDurationMs(stayMs)) : '-',
                responsible: formatRespBadge(log.responsavel_badge),
                requester: matchedReq ? `${matchedReq.requesterName} (${matchedReq.requesterBadge || '-'})` : null,
                requesterRamal: matchedReq?.extension || matchedReq?.requester_ramal || null,
                patientName: matchedReq?.patientName || null,
                patientMv: log.paciente_mv || matchedReq?.patient_mv || null,
                patientBed: matchedReq?.patientBed || null,
                accessories: matchedReq?.accessories?.length ? matchedReq.accessories.join(', ') : null,
                defectOrObs: log.observacoes || (matchedReq?.problem_reported ? matchedReq.problem_description : null),
                isAlert: hasDefectObs || isMaintenanceDest
            });
        });

        // Eventos de Pedidos (Solicitações, Entregas e Recolhimentos)
        auditData.requests.forEach((req, idx) => {
            const ts = req.fulfilledAt || req.timestamp || req.created_at;
            const isReturn = req.kind === 'return_pickup' || req.kind === 'recolhimento';
            const hasProblem = req.problem_reported === true || req.problem_reported === 'true';

            events.push({
                id: `req-${req.id || idx}`,
                category: hasProblem ? 'corretiva' : 'pedido',
                secondaryCategory: 'pedido',
                timestamp: ts,
                requestedAt: req.timestamp,
                fulfilledAt: req.fulfilledAt,
                title: isReturn
                    ? (hasProblem ? 'Solicitação de Recolhimento com Defeito' : 'Solicitação de Recolhimento / Devolução')
                    : 'Pedido Assistencial / Entrega de Equipamento',
                sector: req.sector || req.unit || '-',
                pedidoStatus: PEDIDO_STATUS_MAP[req.status] || req.status,
                isUrgent: req.isUrgent,
                requester: `${req.requesterName || '-'} (Mat: ${req.requesterBadge || '-'})`,
                requesterRamal: req.extension || req.requester_ramal || '-',
                patientName: req.patientName || '-',
                patientMv: req.patient_mv || '-',
                patientBed: req.patientBed || '-',
                accessories: req.accessories?.length ? req.accessories.join(', ') : null,
                defectOrObs: hasProblem
                    ? `Defeito relatado: ${req.problem_description || 'Não detalhado'}`
                    : (req.cancelReason ? `Cancelado por ${req.cancelName || '-'} (${req.cancelBadge || '-'}): ${req.cancelReason}` : null),
                isAlert: hasProblem || req.status === 'cancelled'
            });
        });

        // Eventos de Ocorrências e Danos (ceic_ocorrencias)
        (auditData.occurrences || []).forEach((occ, idx) => {
            const occDuration = (occ.relatado_em && occ.concluido_em)
                ? formatDurationMs(new Date(occ.concluido_em).getTime() - new Date(occ.relatado_em).getTime())
                : (occ.status === 'ativa' && occ.relatado_em ? `${formatDurationMs(Date.now() - new Date(occ.relatado_em).getTime())} (aberta)` : null);

            const detailsParts = [];
            if (occ.defeito_relatado) detailsParts.push(`Defeito: ${occ.defeito_relatado}`);
            if (occ.numero_notificacao) detailsParts.push(`Notificação: ${occ.numero_notificacao}`);
            if (occ.dano_paciente) detailsParts.push('DANO AO PACIENTE: SIM');
            if (occ.observacoes_retorno) detailsParts.push(`Retorno: ${occ.observacoes_retorno}`);

            events.push({
                id: `occ-${occ.id || idx}`,
                category: 'corretiva',
                secondaryCategory: 'corretiva',
                timestamp: occ.relatado_em || occ.created_at,
                requestedAt: occ.relatado_em,
                fulfilledAt: occ.concluido_em,
                title: occ.status === 'ativa' ? 'Ocorrência / Avaria Ativa' : 'Ocorrência / Avaria Concluída',
                sector: occ.setor_origem || 'Não informada',
                pedidoStatus: occ.dano_paciente ? 'DANO AO PACIENTE: SIM' : (occ.numero_notificacao ? `Notif: ${occ.numero_notificacao}` : undefined),
                osNumero: occ.os_numero || null,
                durationLabel: occDuration,
                responsible: occ.relatado_por || null,
                returner: occ.devolvido_por || null,
                receiver: occ.recebido_por || null,
                defectOrObs: detailsParts.join(' | ') || 'Sem detalhes registrados.',
                isAlert: true
            });
        });

        // Eventos de Retorno de Manutenção Corretiva (historico_manutencao)
        auditData.correctives.forEach((corr, idx) => {
            events.push({
                id: `corr-${corr.id || idx}`,
                category: 'corretiva',
                secondaryCategory: 'corretiva',
                timestamp: corr.created_at || corr.data_retorno,
                title: 'Retorno de Manutenção Corretiva',
                returner: corr.returner || '-',
                receiver: `${corr.receiver || '-'}${corr.badge ? ` (Mat: ${corr.badge})` : ''}`,
                defectOrObs: corr.maintenance_notes || 'Sem observações registradas no retorno.',
                isAlert: false
            });
        });

        // Eventos de Manutenção Preventiva (ceic_preventivas)
        auditData.preventives.forEach((prev, idx) => {
            const statusLabels = {
                agendada: 'Agendada',
                segregada: 'Segregada na CEIC',
                em_engenharia: 'Na Engenharia Clínica',
                concluida: 'Concluída',
                cancelada: 'Cancelada'
            };
            const mainTs = prev.concluido_em || prev.enviado_engenharia_em || prev.segregado_em || prev.agendado_em || prev.created_at;
            const prevDuration = (prev.enviado_engenharia_em && prev.concluido_em)
                ? formatDurationMs(new Date(prev.concluido_em).getTime() - new Date(prev.enviado_engenharia_em).getTime())
                : null;

            events.push({
                id: `prev-${prev.id || idx}`,
                category: 'preventiva',
                secondaryCategory: 'preventiva',
                timestamp: mainTs,
                title: `Manutenção Preventiva — ${statusLabels[prev.status] || prev.status}`,
                prevStatus: prev.status,
                mesRef: prev.mes_referencia,
                osNumero: prev.os_numero || null,
                agendadoEm: prev.agendado_em,
                agendadoPor: prev.agendado_por,
                segregadoEm: prev.segregado_em,
                segregadoPor: prev.segregado_por,
                enviadoEm: prev.enviado_engenharia_em,
                entreguePor: prev.entregue_por,
                retiradoPor: prev.retirado_por,
                concluidoEm: prev.concluido_em,
                devolvidoPor: prev.devolvido_por,
                recebidoPor: prev.recebido_por,
                durationLabel: prevDuration,
                defectOrObs: prev.status === 'cancelada' ? (prev.motivo_cancelamento || prev.observacoes) : prev.observacoes,
                isAlert: prev.status === 'cancelada'
            });
        });

        // Ordena do mais recente para o mais antigo
        return events.sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
    }, [timelineModalItem, auditData]);

    const filteredAuditEvents = useMemo(() => {
        return unifiedAuditEvents.filter(ev => {
            if (auditCategoryFilter !== 'all') {
                if (ev.category !== auditCategoryFilter && ev.secondaryCategory !== auditCategoryFilter) return false;
            }
            if (auditStartDate) {
                const startMs = new Date(`${auditStartDate}T00:00:00`).getTime();
                if (new Date(ev.timestamp || 0).getTime() < startMs) return false;
            }
            if (auditEndDate) {
                const endMs = new Date(`${auditEndDate}T23:59:59`).getTime();
                if (new Date(ev.timestamp || 0).getTime() > endMs) return false;
            }
            if (auditSearch.trim()) {
                const q = normLower(auditSearch);
                const hay = normLower([
                    ev.title, ev.origin, ev.destination, ev.sector, ev.responsible,
                    ev.requester, ev.patientName, ev.patientMv, ev.patientBed,
                    ev.accessories, ev.defectOrObs, ev.returner, ev.receiver,
                    ev.osNumero, ev.mesRef, ev.entreguePor, ev.retiradoPor, ev.devolvidoPor, ev.recebidoPor
                ].filter(Boolean).join(' '));
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [unifiedAuditEvents, auditCategoryFilter, auditSearch, auditStartDate, auditEndDate]);

    // Exportar Auditoria Individual (CSV)
    const handleExportAuditCsv = () => {
        if (!timelineModalItem || filteredAuditEvents.length === 0) return;
        const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const headers = [
            'DATA_HORA', 'CATEGORIA', 'EVENTO', 'ORIGEM_SETOR', 'DESTINO', 'TEMPO_NO_SETOR',
            'SOLICITANTE', 'PACIENTE', 'MV', 'LEITO', 'RESPONSAVEL_ENTREGA_RECEBIMENTO',
            'OS_MES_REF', 'DETALHES_ACESSORIOS_DEFEITOS'
        ];
        const rows = filteredAuditEvents.map(ev => [
            formatDateTimeBR(ev.timestamp),
            ev.category.toUpperCase(),
            ev.title,
            ev.origin || ev.sector || '-',
            ev.destination || '-',
            ev.durationLabel || '-',
            ev.requester || '-',
            ev.patientName || '-',
            ev.patientMv || '-',
            ev.patientBed || '-',
            ev.responsible || (ev.returner ? `Dev: ${ev.returner} / Rec: ${ev.receiver}` : (ev.entreguePor ? `Env: ${ev.entreguePor}/${ev.retiradoPor} | Ret: ${ev.devolvidoPor || '-'}/${ev.recebidoPor || '-'}` : '-')),
            ev.osNumero ? `OS ${ev.osNumero} (${ev.mesRef || '-'})` : (ev.mesRef || '-'),
            [ev.accessories, ev.defectOrObs].filter(Boolean).join(' | ') || '-'
        ].map(esc).join(';'));

        const csv = [headers.join(';'), ...rows].join('\n');
        const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `auditoria_${timelineModalItem.tag}_${Date.now()}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    // Exportar Auditoria Individual (PDF)
    const handleExportAuditPdf = () => {
        if (!timelineModalItem) return;
        const printWindow = window.open('', '', 'width=1050,height=750');
        if (!printWindow) return alert('Permita pop-ups para gerar o PDF.');

        const rowsHtml = filteredAuditEvents.map(ev => {
            const localInfo = ev.origin
                ? `<strong>${ev.origin}</strong> ➔ <strong>${ev.destination}</strong>`
                : (ev.sector ? `<strong>${ev.sector}</strong>` : (ev.osNumero ? `OS: <strong>${ev.osNumero}</strong>` : '-'));
            const pacienteInfo = (ev.patientName && ev.patientName !== '-') || (ev.patientMv && ev.patientMv !== '-')
                ? `${ev.patientName || '-'}<br/><span style="color:#555;font-size:10px">MV: ${ev.patientMv || '-'} | Leito: ${ev.patientBed || '-'}</span>`
                : '-';
            const respInfo = ev.responsible
                || (ev.returner ? `Dev: ${ev.returner}<br/>Rec: ${ev.receiver}` : '')
                || (ev.entreguePor ? `Env: ${ev.entreguePor} / ${ev.retiradoPor}<br/>Ret: ${ev.devolvidoPor || '-'} / ${ev.recebidoPor || '-'}` : '')
                || ev.agendadoPor
                || '-';
            const obsInfo = [ev.accessories, ev.defectOrObs].filter(Boolean).join('<br/>') || '-';

            return `
                <tr>
                    <td style="white-space:nowrap">${formatDateTimeBR(ev.timestamp)}</td>
                    <td><strong>${ev.title}</strong><br/><span style="color:#666;font-size:10px">${ev.pedidoStatus || ''}</span></td>
                    <td>${localInfo}</td>
                    <td>${ev.durationLabel || '-'}</td>
                    <td>${ev.requester || '-'}</td>
                    <td>${pacienteInfo}</td>
                    <td>${respInfo}</td>
                    <td>${obsInfo}</td>
                </tr>
            `;
        }).join('');

        const html = `
            <html><head><title>Relatório de Auditoria — ${timelineModalItem.tag}</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 20px; color: #1f2937; }
                .header { border-bottom: 2px solid #6b21a8; padding-bottom: 10px; margin-bottom: 14px; }
                h2 { margin: 0 0 4px 0; color: #581c87; }
                .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; font-size: 12px; }
                .box { background: #f9fafb; border: 1px solid #e5e7eb; padding: 8px; border-radius: 6px; }
                .box strong { display: block; font-size: 10px; color: #6b7280; text-transform: uppercase; }
                .alert { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 8px; border-radius: 6px; font-size: 12px; margin-bottom: 12px; }
                table { width: 100%; border-collapse: collapse; font-size: 11px; }
                th, td { border: 1px solid #d1d5db; padding: 6px; text-align: left; vertical-align: top; }
                th { background: #f3f4f6; font-weight: bold; }
            </style></head>
            <body>
                <div class="header">
                    <h2>Prontuário de Auditoria do Equipamento — ${timelineModalItem.tag}</h2>
                    <div style="font-size:12px;color:#4b5563">
                        ${timelineModalItem.type || '-'} — ${timelineModalItem.model || '-'} | Gerado em: ${new Date().toLocaleString('pt-BR')}
                    </div>
                </div>
                <div class="grid">
                    <div class="box"><strong>Status / Local Atual</strong>${STATUS_LABEL_MAP[timelineModalItem.status] || timelineModalItem.status} — ${timelineModalItem.location || '-'}</div>
                    <div class="box"><strong>Paciente Atual</strong>${timelineModalItem.patientName || '-'} (MV: ${timelineModalItem.patient_mv || '-'})</div>
                    <div class="box"><strong>Total de Eventos</strong>${filteredAuditEvents.length} registros exibidos</div>
                    <div class="box"><strong>Corretivas / Preventivas</strong>${auditData.correctives.length} corr. / ${auditData.preventives.length} prev.</div>
                </div>
                ${timelineModalItem.defectDescription ? `<div class="alert"><strong>Defeito / Ocorrência Atual:</strong> ${timelineModalItem.defectDescription} ${timelineModalItem.notificationNumber ? `| Notificação: ${timelineModalItem.notificationNumber}` : ''} ${timelineModalItem.serviceRequestNumber ? `| OS: ${timelineModalItem.serviceRequestNumber}` : ''}</div>` : ''}
                <table>
                    <thead>
                        <tr>
                            <th>Data / Hora</th>
                            <th>Evento</th>
                            <th>Origem / Destino / Setor</th>
                            <th>Tempo</th>
                            <th>Solicitante</th>
                            <th>Paciente / MV / Leito</th>
                            <th>Entrega / Recebimento</th>
                            <th>Acessórios / Ocorrências / Defeitos</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHtml || '<tr><td colspan="8" style="text-align:center;padding:16px">Nenhum evento registrado no filtro atual.</td></tr>'}</tbody>
                </table>
                <script>window.onload = function() { window.print(); }</script>
            </body></html>
        `;
        printWindow.document.open();
        printWindow.document.write(html);
        printWindow.document.close();
    };

    // ===== FORMULÁRIO CRUD (ADICIONAR / EDITAR) =====
    const initialFormState = {
        tag: '', model: '', type: '', status: 'available', location: 'CEIC'
    };
    const [formData, setFormData] = useState(initialFormState);

    const types = useMemo(() => {
        const uniqueTypes = new Set(inventory.map(i => i.type || 'Outros'));
        return Array.from(uniqueTypes).sort();
    }, [inventory]);

    const filteredInventory = useMemo(() => {
        return inventory.filter(item => {
            const q = normLower(search);
            const matchesSearch = !q
                || normLower(item.tag).includes(q)
                || normLower(item.model).includes(q)
                || normLower(item.type).includes(q)
                || normLower(item.patientName).includes(q)
                || normLower(item.patient_mv).includes(q);

            const matchesType = selectedType ? item.type === selectedType : true;

            const matchesUnit = selectedUnits.length === 0
                ? true
                : selectedUnits.some(u => normUpper(item.location || 'CEIC') === normUpper(u));

            const itemStatusNorm = normLower(item.status);
            const matchesStatus = !selectedStatus
                ? true
                : selectedStatus === 'in_use'
                    ? (itemStatusNorm === 'in_use' || itemStatusNorm === 'allocated')
                    : selectedStatus === 'inactive'
                        ? (itemStatusNorm === 'inactive' || itemStatusNorm === 'inativo')
                        : itemStatusNorm === selectedStatus;

            return matchesSearch && matchesType && matchesUnit && matchesStatus;
        });
    }, [inventory, search, selectedType, selectedUnits, selectedStatus]);

    const hasActiveFilters = Boolean(search || selectedType || selectedUnits.length > 0 || selectedStatus);

    const escapeCsv = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;

    const handleExportExcel = () => {
        if (filteredInventory.length === 0) return;
        const headers = ['TAG', 'TIPO', 'MODELO', 'STATUS', 'LOCAL', 'PACIENTE', 'MV'];
        let csvContent = headers.join(';') + '\n';
        filteredInventory.forEach(item => {
            const row = [
                item.tag,
                item.type,
                item.model,
                STATUS_LABEL_MAP[item.status] || item.status,
                item.location,
                item.patientName || '-',
                item.patient_mv || '-'
            ];
            csvContent += row.map(escapeCsv).join(';') + '\n';
        });
        const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `frota_${selectedType || 'todos'}.csv`;
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleExportPdf = () => {
        if (filteredInventory.length === 0) return;
        const printWindow = window.open('', '', 'width=900,height=650');
        if (!printWindow) {
            alert('O navegador bloqueou a janela pop-up. Permita pop-ups para gerar o PDF.');
            return;
        }
        const dateStr = new Date().toLocaleString('pt-BR');
        const filterSummary = [
            selectedType ? `Tipo: ${selectedType}` : 'Todos os Tipos',
            selectedUnits.length > 0 ? `Unidades: ${selectedUnits.join(', ')}` : 'Todas as Unidades',
            selectedStatus ? `Status: ${STATUS_LABEL_MAP[selectedStatus] || selectedStatus}` : 'Todos os Status'
        ].join(' | ');

        const html = `
            <html><head><title>Relatório de Frota</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 20px; }
                table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 12px; }
                th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
                th { background-color: #f4f4f4; }
            </style></head>
            <body>
                <h2>Relatório de Frota CEIC</h2>
                <p style="font-size:12px;color:#555">${filterSummary}</p>
                <p style="font-size:12px;color:#555">Gerado em: ${dateStr} | Total: ${filteredInventory.length} itens</p>
                <table>
                    <thead><tr><th>TAG</th><th>Tipo</th><th>Modelo</th><th>Status</th><th>Local</th></tr></thead>
                    <tbody>${filteredInventory.map(i => `<tr><td><strong>${i.tag}</strong></td><td>${i.type}</td><td>${i.model}</td><td>${STATUS_LABEL_MAP[i.status] || i.status}</td><td>${i.location}</td></tr>`).join('')}</tbody>
                </table>
                <script>window.onload = function() { window.print(); window.close(); }</script>
            </body></html>
        `;
        printWindow.document.open();
        printWindow.document.write(html);
        printWindow.document.close();
    };

    const openModal = (item = null) => {
        if (item) {
            setEditingId(item.id);
            setFormData({
                tag: item.tag, model: item.model, type: item.type, status: item.status, location: item.location
            });
        } else {
            setEditingId(null);
            setFormData(initialFormState);
        }
        setIsModalOpen(true);
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!formData.tag.trim() || !formData.model.trim() || !formData.type.trim()) {
            showNotification('error', 'Preencha os campos TAG, Modelo e Tipo.');
            return;
        }

        const activeStatuses = ['available', 'in_use'];
        const tagExists = inventory.some(i =>
            normUpper(i.tag) === normUpper(formData.tag) &&
            activeStatuses.includes(normLower(i.status)) &&
            i.id !== editingId
        );
        if (tagExists) {
            showNotification('error', 'REGRA_NEGOCIO_EQUIPAMENTO_ATIVO_DUPLICADO: Já existe equipamento ativo com esta TAG.');
            return;
        }

        if (editingId) {
            onEdit(editingId, { ...formData, tag: formData.tag.toUpperCase() });
        } else {
            onAdd({ ...formData, tag: formData.tag.toUpperCase() });
        }
        setIsModalOpen(false);
    };

    return (
        <div className="pb-20 animate-fade-in max-w-6xl mx-auto" data-testid="equipment-management-screen">
            {/* MODAL: ADICIONAR / EDITAR EQUIPAMENTO */}
            {isModalOpen && createPortal(
                <div className="modal-overlay z-50">
                    <div className="bg-white p-6 rounded-2xl shadow-2xl max-w-md w-full animate-fade-in max-h-[85vh] overflow-y-auto">
                        <div className="flex justify-between items-center mb-5 border-b pb-3">
                            <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                                <Database size={20} className="text-purple-600" />
                                {editingId ? 'Editar Equipamento' : 'Novo Equipamento'}
                            </h3>
                            <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                                <X size={20} />
                            </button>
                        </div>
                        <form onSubmit={handleSubmit} className="space-y-4" data-testid="equipment-form">
                            <div>
                                <label className="label">TAG do Patrimônio *</label>
                                <input data-testid="equipment-tag-input" className="input font-mono uppercase" value={formData.tag}
                                    onChange={e => setFormData({ ...formData, tag: String(e.target.value).toUpperCase() })}
                                    placeholder="Ex: EVEN0001" autoFocus />
                            </div>
                            <div>
                                <label className="label">Modelo do Equipamento *</label>
                                <input data-testid="equipment-model-input" className="input" value={formData.model} onChange={e =>
                                    setFormData({ ...formData, model: e.target.value })} placeholder="Ex: Bennett 840" />
                            </div>
                            <div>
                                <label className="label">Tipo Genérico (Categoria) *</label>
                                <input data-testid="equipment-type-input" className="input uppercase" value={formData.type} onChange={e =>
                                    setFormData({ ...formData, type: String(e.target.value).toUpperCase() })} placeholder="Ex: VMI" />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="label">Status</label>
                                    <select data-testid="equipment-status-select" className="input" value={formData.status} onChange={e =>
                                        setFormData({ ...formData, status: e.target.value })}>
                                        <option value="available">Disponível</option>
                                        <option value="in_use">Em Uso</option>
                                        <option value="pickup_requested">Devolução Solicitada</option>
                                        <option value="maintenance">Manutenção</option>
                                        <option value="cleaning">Higienização</option>
                                        <option value="preventive">Ag. Preventiva</option>
                                        <option value="backup">Backup (Restrito)</option>
                                        <option value="inactive">Inativo (Baixa)</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="label">Localização</label>
                                    <input className="input" list="locationOptions"
                                        value={formData.location} onChange={e => setFormData({
                                            ...formData,
                                            location: e.target.value
                                        })} placeholder="Ex: CEIC" />
                                    <datalist id="locationOptions">
                                        <option value="CEIC" />
                                        <option value="Ag. Preventiva" />
                                        <option value="Engenharia Clínica" />
                                        <option value="Higienização CEIC" />
                                        {['03DN', '03DS', '04GN', '04GS', '04CC', '04DN', '04DS', 'Centro Cirúrgico'].map(l =>
                                            <option key={l} value={l} />)}
                                    </datalist>
                                </div>
                            </div>
                            <div className="pt-4 flex gap-3">
                                <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 py-2 bg-gray-100 text-gray-600 font-bold rounded-xl hover:bg-gray-200">Cancelar</button>
                                <button data-testid="equipment-save-button" type="submit"
                                    className="flex-1 py-2 bg-purple-600 text-white font-bold rounded-xl hover:bg-purple-700 shadow-md shadow-purple-200">Salvar
                                    Dados</button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {/* MODAL: REAGRUPAR ACESSÓRIOS (KITS) */}
            {isRegroupModalOpen && createPortal(
                <div className="modal-overlay z-[60]">
                    <div className="bg-white p-6 rounded-2xl shadow-2xl max-w-4xl w-full animate-fade-in max-h-[85vh] flex flex-col">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-xl font-bold text-gray-800 flex items-center gap-2"><Link2 className="text-orange-600" /> Acessórios Órfãos / Retidos</h3>
                            <button onClick={() => setIsRegroupModalOpen(false)}><X className="text-gray-400" /></button>
                        </div>
                        <p className="text-sm text-gray-600 mb-4">Abaixo estão os acessórios de kits (Cabos, Células, Cassetes, Umidificadores) que ficaram retidos nos setores após o recolhimento do equipamento principal. Você pode forçar o retorno deles para a CEIC clicando em "Devolver para CEIC".</p>

                        <div className="flex-1 overflow-y-auto mb-4 border border-gray-100 rounded-xl relative min-h-[300px]">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-gray-50 border-b border-gray-100 sticky top-0 shadow-sm">
                                    <tr>
                                        <th className="p-3 font-bold text-gray-500 uppercase">Acessório (TAG)</th>
                                        <th className="p-3 font-bold text-gray-500 uppercase">Setor Retido</th>
                                        <th className="p-3 font-bold text-gray-500 uppercase text-right">Ação</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {inventory.filter(e => {
                                        const isAccessory = normUpper(e.type).includes('CABO DE CAPNOGRAFIA') || normUpper(e.type).includes('CELULA DE CAPNOGRAFIA') || normUpper(e.type).includes('CÉLULA DE CAPNOGRAFIA') || normUpper(e.type).includes('CASSETE') || normUpper(e.type).includes('UMIDIFICADOR') || normUpper(e.type) === 'MODULO MULTIPARAMETRICO';
                                        return isAccessory && e.location !== 'CEIC' && e.status !== 'inativo' && e.status !== 'maintenance';
                                    }).length === 0 && (
                                        <tr><td colSpan="3" className="p-8 text-center text-gray-400">Nenhum acessório órfão encontrado nos setores. Todos estão na base ou acompanhando pacientes.</td></tr>
                                    )}
                                    {inventory.filter(e => {
                                        const isAccessory = normUpper(e.type).includes('CABO DE CAPNOGRAFIA') || normUpper(e.type).includes('CELULA DE CAPNOGRAFIA') || normUpper(e.type).includes('CÉLULA DE CAPNOGRAFIA') || normUpper(e.type).includes('CASSETE') || normUpper(e.type).includes('UMIDIFICADOR') || normUpper(e.type) === 'MODULO MULTIPARAMETRICO';
                                        return isAccessory && e.location !== 'CEIC' && e.status !== 'inativo' && e.status !== 'maintenance';
                                    }).map(acc => (
                                        <tr key={acc.id} className={`border-b border-gray-50 hover:bg-gray-50 ${linkingAccessory?.id === acc.id ? 'bg-purple-50' : ''}`}>
                                            <td className="p-3">
                                                <div className="font-bold text-gray-800">{acc.tag}</div>
                                                <div className="text-xs text-gray-500">{acc.type}</div>
                                            </td>
                                            <td className="p-3 font-bold text-orange-600">{acc.location} <span className="text-xs text-gray-400 font-normal">({acc.patient_mv || 'Sem MV'})</span></td>
                                            <td className="p-3 text-right">
                                                <div className="flex justify-end gap-2">
                                                    <button onClick={() => { setLinkingAccessory(acc); setTargetLinkTag(''); }} className="px-3 py-1.5 bg-purple-100 text-purple-700 font-bold text-xs rounded-lg hover:bg-purple-200 transition-colors">
                                                        Vincular...
                                                    </button>
                                                    <button onClick={async () => {
                                                        if (window.confirm(`Tem certeza que este ${acc.type} (${acc.tag}) foi recolhido fisicamente e deve ser retornado à base CEIC?`)) {
                                                            if (onReturnByTag) {
                                                                await onReturnByTag({ tag: acc.tag, hasDefect: false, defectDescription: '', returnedAllAccessories: true, unitNotified: false, patientDamage: false, notificationNumber: '' });
                                                                showNotification('success', 'Acessório devolvido para a base e reagrupado ao estoque!');
                                                                if (linkingAccessory?.id === acc.id) setLinkingAccessory(null);
                                                            } else {
                                                                showNotification('error', 'Função de devolução não injetada corretamente na Gestão de Frota.');
                                                            }
                                                        }
                                                    }} className="px-3 py-1.5 bg-gray-900 text-white font-bold text-xs rounded-lg hover:bg-black transition-colors">
                                                        Devolver
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {linkingAccessory && (
                            <div className="mt-2 p-4 border border-purple-200 bg-purple-50 rounded-xl animate-fade-in shadow-sm">
                                <h4 className="font-bold text-purple-900 mb-2 flex items-center gap-2"><Link2 size={16} /> Vincular "{linkingAccessory.tag}" a qual Equipamento Principal?</h4>
                                <div className="flex flex-col md:flex-row gap-3 items-center">
                                    <div className="flex-1 w-full relative">
                                        <input
                                            list="mainEquipmentsList"
                                            className="input w-full bg-white font-mono uppercase"
                                            placeholder="Digite ou selecione a TAG do equipamento principal..."
                                            value={targetLinkTag}
                                            onChange={(e) => setTargetLinkTag(e.target.value.toUpperCase())}
                                        />
                                        <datalist id="mainEquipmentsList">
                                            {inventory.filter(e => {
                                                if (e.tag === linkingAccessory.tag || e.status === 'inativo') return false;
                                                const accType = normUpper(linkingAccessory.type);
                                                const mainType = normUpper(e.type);
                                                if (accType.includes('CAPNOGRAFIA')) {
                                                    return mainType.includes('MODULO DE CAPNOGRAFIA') || mainType.includes('MÓDULO DE CAPNOGRAFIA');
                                                } else if (accType === 'MODULO MULTIPARAMETRICO') {
                                                    return mainType === 'MONITOR DE TRANSPORTE';
                                                } else if (accType.includes('CASSETE') || accType.includes('UMIDIFICADOR')) {
                                                    return mainType.includes('VENTILADOR') || mainType.includes('ALTO FLUXO');
                                                }
                                                return !mainType.includes('CABO') && !mainType.includes('CELULA') && !mainType.includes('CÉLULA') && !mainType.includes('CASSETE') && !mainType.includes('UMIDIFICADOR');
                                            }).map(e => (
                                                <option key={e.tag} value={e.tag}>{e.type} ({e.location})</option>
                                            ))}
                                        </datalist>
                                    </div>
                                    <div className="flex gap-2 w-full md:w-auto">
                                        <button onClick={() => {
                                            const targetEq = inventory.find(e => e.tag === targetLinkTag);
                                            if (!targetEq) { showNotification('error', 'Equipamento principal não encontrado.'); return; }
                                            if (window.confirm(`Deseja vincular o acessório ${linkingAccessory.tag} ao equipamento ${targetEq.tag}? O acessório passará a estar em ${targetEq.location} com o mesmo status do equipamento principal.`)) {
                                                onEdit(linkingAccessory.id, {
                                                    location: targetEq.location,
                                                    status: targetEq.status,
                                                    patient_mv: targetEq.patient_mv || '',
                                                    transferTo: targetEq.transferTo || '',
                                                    transferStatus: targetEq.transferStatus || ''
                                                });
                                                showNotification('success', `Acessório ${linkingAccessory.tag} vinculado ao ${targetEq.tag} com sucesso.`);
                                                setLinkingAccessory(null);
                                            }
                                        }} className="px-4 py-2 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700 w-full md:w-auto">Confirmar</button>
                                        <button onClick={() => setLinkingAccessory(null)} className="px-4 py-2 bg-white text-gray-700 font-bold rounded-lg border border-gray-200 hover:bg-gray-50 w-full md:w-auto">Cancelar</button>
                                    </div>
                                </div>
                                <p className="text-xs text-purple-700 mt-2">O acessório será logicamente transferido para o mesmo setor e paciente do equipamento principal selecionado.</p>
                            </div>
                        )}
                    </div>
                </div>,
                document.body
            )}

            {/* CABEÇALHO PRINCIPAL */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                    <Database className="text-purple-600" /> Gestão da Frota
                </h2>
                <div className="flex flex-wrap gap-2">
                    <button onClick={() => setIsRegroupModalOpen(true)} className="h-[44px] px-4 bg-orange-600 text-white font-bold rounded-xl hover:bg-orange-700 flex items-center shadow-lg shadow-orange-200 transition-colors">
                        <Link2 size={20} className="mr-2" /> Reagrupar Acessórios (Kits)
                    </button>
                    <button data-testid="create-equipment-button" onClick={() => openModal()} className="h-[44px] px-4 bg-purple-600 text-white font-bold rounded-xl hover:bg-purple-700 flex items-center shadow-lg shadow-purple-200 transition-colors">
                        <PlusCircle size={20} className="mr-2" /> Adicionar Equipamento
                    </button>
                </div>
            </div>

            {/* PAINEL DA FROTA + FILTROS */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-visible animate-fade-in">
                <div className="p-4 bg-gray-50 border-b border-gray-200 space-y-3 rounded-t-xl">
                    <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
                        <div className="flex flex-col md:flex-row gap-3 flex-1">
                            {/* Busca por texto */}
                            <div className="relative flex-1 min-w-[200px]">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 z-20 pointer-events-none" size={18} />
                                <input data-testid="equipment-search-input" className="input pl-10 bg-white text-sm"
                                    placeholder="Buscar TAG, Modelo, Tipo ou Paciente..." value={search} onChange={e =>
                                        setSearch(e.target.value)} />
                            </div>

                            {/* Lista suspensa: Tipo de Equipamento */}
                            <select
                                className="input bg-white w-full md:w-56 text-sm"
                                value={selectedType} onChange={(e) => setSelectedType(e.target.value)}>
                                <option value="">Todos os Tipos</option>
                                {types.map(type => <option key={type} value={type}>{type}</option>)}
                            </select>

                            {/* Lista suspensa MULTI-SELEÇÃO: Unidades / Locais */}
                            <div className={`relative w-full md:w-64 ${isUnitDropdownOpen ? 'z-[9999]' : 'z-20'}`} ref={unitDropdownRef}>
                                <button
                                    type="button"
                                    onClick={() => setIsUnitDropdownOpen(prev => !prev)}
                                    className={`input bg-white w-full text-sm flex items-center justify-between gap-2 text-left cursor-pointer ${isUnitDropdownOpen ? 'ring-2 ring-blue-500 border-blue-600' : ''}`}
                                    style={{ backgroundColor: '#ffffff', opacity: 1 }}
                                >
                                    <span className="truncate flex items-center gap-1.5">
                                        <MapPin size={15} className="text-purple-600 shrink-0" />
                                        {selectedUnits.length === 0
                                            ? <span className="text-gray-600">Todas as Unidades</span>
                                            : selectedUnits.length === 1
                                                ? <span className="font-bold text-purple-800">{selectedUnits[0]}</span>
                                                : <span className="font-bold text-purple-800">{selectedUnits.length} unidades selecionadas</span>
                                        }
                                    </span>
                                    <ChevronDown size={16} className={`text-gray-500 shrink-0 transition-transform ${isUnitDropdownOpen ? 'rotate-180 text-blue-600' : ''}`} />
                                </button>

                                {isUnitDropdownOpen && (
                                    <div
                                        className="absolute left-0 right-0 top-full mt-1.5 bg-white border-2 border-blue-500 rounded-xl shadow-2xl overflow-hidden"
                                        style={{ zIndex: 100000, backgroundColor: '#ffffff', opacity: 1 }}
                                    >
                                        <div className="p-2 border-b border-gray-200 bg-gray-50 space-y-2" style={{ backgroundColor: '#f9fafb' }}>
                                            <div className="flex items-center gap-1.5 bg-white border border-gray-300 rounded-lg px-2 py-1">
                                                <Search size={14} className="text-gray-400 shrink-0" />
                                                <input
                                                    type="text"
                                                    autoFocus
                                                    className="w-full text-xs bg-white outline-none text-gray-800"
                                                    placeholder="Buscar unidade..."
                                                    value={unitSearch}
                                                    onChange={(e) => setUnitSearch(e.target.value)}
                                                />
                                            </div>
                                            <div className="flex justify-between text-[11px] font-bold px-1">
                                                <button type="button" onClick={() => setSelectedUnits(unitOptions.map(u => u.value))} className="text-blue-600 hover:underline">
                                                    Selecionar Todas
                                                </button>
                                                <button type="button" onClick={() => setSelectedUnits([])} className="text-red-600 hover:underline">
                                                    Limpar ({selectedUnits.length})
                                                </button>
                                            </div>
                                        </div>
                                        <div className="max-h-60 overflow-y-auto divide-y divide-gray-100 bg-white">
                                            {filteredUnitOptions.length > 0 ? filteredUnitOptions.map(opt => {
                                                const checked = selectedUnits.includes(opt.value);
                                                return (
                                                    <label
                                                        key={opt.value}
                                                        className={`flex items-center justify-between gap-2 px-3 py-2.5 text-xs cursor-pointer transition-colors ${checked ? 'bg-purple-50 text-purple-900 font-bold' : 'bg-white text-gray-700 hover:bg-blue-50'}`}
                                                    >
                                                        <span className="flex items-center gap-2 min-w-0">
                                                            <input
                                                                type="checkbox"
                                                                checked={checked}
                                                                onChange={() => toggleUnitSelection(opt.value)}
                                                                className="w-4 h-4 text-purple-600 rounded border-gray-300 focus:ring-purple-500 shrink-0"
                                                            />
                                                            <span className="truncate" title={opt.label}>{opt.label}</span>
                                                        </span>
                                                        <span className="text-[10px] font-mono bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded shrink-0">{opt.count}</span>
                                                    </label>
                                                );
                                            }) : (
                                                <div className="p-4 text-center text-xs text-gray-400">Nenhuma unidade encontrada.</div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Contagem + Exportação */}
                        <div className="flex items-center gap-3 justify-between lg:justify-end shrink-0">
                            <span className="text-sm font-bold text-gray-600">Total: {filteredInventory.length} itens</span>
                            <div className="flex gap-2">
                                <button onClick={handleExportExcel} disabled={filteredInventory.length === 0} className="px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 font-bold text-xs hover:bg-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed">Exportar Excel</button>
                                <button onClick={handleExportPdf} disabled={filteredInventory.length === 0} className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 font-bold text-xs hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed">Exportar PDF</button>
                            </div>
                        </div>
                    </div>

                    {/* Chips de Unidades selecionadas + Botão Limpar Filtros */}
                    {(selectedUnits.length > 0 || hasActiveFilters) && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                            {selectedUnits.map(unit => (
                                <span key={unit} className="inline-flex items-center gap-1 bg-purple-100 text-purple-900 border border-purple-200 px-2.5 py-1 rounded-full text-xs font-bold">
                                    <MapPin size={12} /> {unit}
                                    <button type="button" onClick={() => toggleUnitSelection(unit)} className="text-purple-600 hover:text-purple-900 ml-0.5">
                                        <X size={13} />
                                    </button>
                                </span>
                            ))}
                            {selectedStatus && (
                                <span className="inline-flex items-center gap-1 bg-blue-100 text-blue-900 border border-blue-200 px-2.5 py-1 rounded-full text-xs font-bold">
                                    Status: {STATUS_LABEL_MAP[selectedStatus] || selectedStatus}
                                    <button type="button" onClick={() => setSelectedStatus('')} className="text-blue-600 hover:text-blue-900 ml-0.5">
                                        <X size={13} />
                                    </button>
                                </span>
                            )}
                            {hasActiveFilters && (
                                <button
                                    type="button"
                                    onClick={() => { setSearch(''); setSelectedType(''); setSelectedUnits([]); setSelectedStatus(''); }}
                                    className="text-xs font-bold text-red-600 hover:underline ml-auto"
                                >
                                    Limpar todos os filtros
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {/* TABELA DA FROTA */}
                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead className="bg-white border-b border-gray-200">
                            <tr>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">TAG</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Equipamento</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">
                                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                        <span>Status Local</span>
                                        <select
                                            aria-label="Filtrar por Status Local"
                                            value={selectedStatus}
                                            onChange={(e) => setSelectedStatus(e.target.value)}
                                            className="text-xs font-semibold normal-case text-gray-700 bg-gray-50 border border-gray-300 rounded-lg px-2 py-1 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 cursor-pointer"
                                        >
                                            {STATUS_OPTIONS.map(opt => (
                                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                                            ))}
                                        </select>
                                    </div>
                                </th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase text-right">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 bg-white">
                            {filteredInventory.length > 0 ? filteredInventory.map(item => (
                                <tr key={item.id} data-testid="equipment-row" className="hover:bg-gray-50 transition-colors">
                                    <td data-testid="equipment-real-tag" className="p-4 font-mono font-bold text-gray-800">{item.tag}</td>
                                    <td className="p-4 text-sm">
                                        <div className="font-bold text-gray-800">{item.type}</div>
                                        <div className="text-xs text-gray-500">{item.model}</div>
                                    </td>
                                    <td data-testid="equipment-real-status" className="p-4 text-sm">
                                        <StatusBadge status={item.status} />
                                        <span data-testid="equipment-real-location" className="text-xs text-gray-500 block mt-1 font-medium">
                                            {item.location}{item.specificLocation ? ` • ${item.specificLocation}` : ''}
                                        </span>
                                    </td>
                                    <td className="p-4">
                                        <div className="flex gap-1 justify-end">
                                            <button onClick={() => fetchTimeline(item)} className="px-2.5 py-1.5 text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors flex items-center gap-1 text-xs font-bold" title="Ver Prontuário e Linha do Tempo (Auditoria)">
                                                <Clock size={16} /> <span className="hidden sm:inline">Auditoria</span>
                                            </button>
                                            <button onClick={() => openModal(item)} className="p-2 text-purple-600 hover:text-purple-800 hover:bg-purple-50 rounded-lg transition-colors" title="Editar">
                                                <Edit size={18} />
                                            </button>
                                            <button onClick={() => {
                                                const confirmText = window.prompt('ATENÇÃO: A exclusão permanente apaga todo o histórico.\n\nPara inativar o equipamento (RECOMENDADO), feche este aviso e altere o status para "Inativo (Baixa)" clicando no botão Editar.\n\nSe você realmente precisa EXCLUIR do banco de dados, digite a palavra EXCLUIR abaixo:');
                                                if (confirmText === 'EXCLUIR') {
                                                    onDelete(item.id);
                                                } else if (confirmText !== null) {
                                                    alert('Exclusão cancelada. Palavra de segurança incorreta ou vazia.');
                                                }
                                            }} className="p-2 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors" title="Excluir Permanentemente">
                                                <Trash2 size={18} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            )) : (
                                <tr>
                                    <td colSpan="4" className="p-8 text-center text-gray-500">
                                        Nenhum equipamento encontrado com os filtros aplicados.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* ================================================================= */}
            {/* MODAL: PRONTUÁRIO E LINHA DO TEMPO COMPLETA (AUDITORIA)           */}
            {/* ================================================================= */}
            {timelineModalItem && createPortal(
                <div className="modal-overlay z-[100]">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full animate-fade-in h-[92vh] max-h-[92vh] overflow-hidden flex flex-col">
                        {/* Cabeçalho do Modal */}
                        <div className="p-5 bg-gradient-to-r from-purple-700 to-blue-700 text-white flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shrink-0">
                            <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-mono font-black text-xl bg-white/20 px-3 py-0.5 rounded-lg">{timelineModalItem.tag}</span>
                                    <h3 className="text-lg font-bold">{timelineModalItem.type || 'Equipamento'}</h3>
                                </div>
                                <p className="text-xs text-purple-100 mt-1">
                                    Modelo: <strong>{timelineModalItem.model || '-'}</strong> • Prontuário Completo e Linha do Tempo para Auditoria
                                </p>
                            </div>
                            <div className="flex items-center gap-2 self-end sm:self-auto">
                                <button type="button" onClick={handleExportAuditCsv} disabled={filteredAuditEvents.length === 0}
                                    className="px-3 py-1.5 text-xs font-bold bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-white rounded-lg flex items-center gap-1.5 transition-colors">
                                    <FileText size={14} /> Excel (CSV)
                                </button>
                                <button type="button" onClick={handleExportAuditPdf}
                                    className="px-3 py-1.5 text-xs font-bold bg-white text-purple-800 hover:bg-purple-50 rounded-lg flex items-center gap-1.5 transition-colors">
                                    <Printer size={14} /> Exportar PDF
                                </button>
                                <button type="button" onClick={() => setTimelineModalItem(null)}
                                    className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors">
                                    <X size={22} />
                                </button>
                            </div>
                        </div>

                        {/* Resumo Atual + KPIs do Equipamento */}
                        <div className="p-4 bg-gray-50 border-b border-gray-200 space-y-3 shrink-0">
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                                <div className="bg-white p-3 rounded-xl border border-gray-200">
                                    <div className="text-[10px] font-bold text-gray-400 uppercase">Status / Local Atual</div>
                                    <div className="mt-1 flex items-center gap-2 flex-wrap">
                                        <StatusBadge status={timelineModalItem.status} />
                                    </div>
                                    <div className="text-xs font-bold text-gray-700 mt-1 flex items-center gap-1">
                                        <MapPin size={12} className="text-purple-600 shrink-0" />
                                        <span className="truncate">{timelineModalItem.location || 'CEIC'}{timelineModalItem.specificLocation ? ` • ${timelineModalItem.specificLocation}` : ''}</span>
                                    </div>
                                    {timelineModalItem.in_use_since && ['in_use', 'allocated', 'pickup_requested'].includes(timelineModalItem.status) && (
                                        <div className="text-[11px] text-amber-700 font-semibold mt-0.5">Em uso há {formatElapsed(timelineModalItem.in_use_since)}</div>
                                    )}
                                </div>

                                <div className="bg-white p-3 rounded-xl border border-gray-200">
                                    <div className="text-[10px] font-bold text-gray-400 uppercase">Paciente Atual</div>
                                    <div className="text-sm font-bold text-gray-800 mt-1 truncate">
                                        {timelineModalItem.patientName || 'Nenhum alocado'}
                                    </div>
                                    <div className="text-xs text-gray-500 font-mono mt-0.5">
                                        MV: {timelineModalItem.patient_mv || '-'}
                                    </div>
                                </div>

                                <div className="bg-white p-3 rounded-xl border border-gray-200">
                                    <div className="text-[10px] font-bold text-gray-400 uppercase">Movimentações / Pedidos</div>
                                    <div className="text-xl font-black text-blue-700 mt-0.5">
                                        {auditData.movements.length} <span className="text-xs font-semibold text-gray-400">mov.</span> / {auditData.requests.length} <span className="text-xs font-semibold text-gray-400">ped.</span>
                                    </div>
                                    <div className="text-[11px] text-gray-500">Última limpeza: {timelineModalItem.lastCleaned ? formatDateTimeBR(timelineModalItem.lastCleaned) : '-'}</div>
                                </div>

                                <div className="bg-white p-3 rounded-xl border border-gray-200">
                                    <div className="text-[10px] font-bold text-gray-400 uppercase">Engenharia Clínica</div>
                                    <div className="text-xl font-black text-orange-600 mt-0.5">
                                        {auditData.correctives.length} <span className="text-xs font-semibold text-gray-400">corr.</span> / {auditData.preventives.length} <span className="text-xs font-semibold text-gray-400">prev.</span>
                                    </div>
                                    <div className="text-[11px] text-gray-500">
                                        {timelineModalItem.preventiveScheduled ? '⚠️ Preventiva agendada' : 'Sem alerta de preventiva'}
                                    </div>
                                </div>
                            </div>

                            {/* Alerta de Defeito / Ocorrência Ativa */}
                            {(timelineModalItem.defectDescription || timelineModalItem.patientDamage || timelineModalItem.notificationNumber || timelineModalItem.serviceRequestNumber) && (
                                <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-900 flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-start gap-2">
                                        <AlertTriangle size={16} className="text-red-600 shrink-0 mt-0.5" />
                                        <div>
                                            <span className="font-bold">Registro de Ocorrência / Defeito no Equipamento: </span>
                                            <span>{timelineModalItem.defectDescription || 'Sem descrição'}</span>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {timelineModalItem.serviceRequestNumber && (
                                            <span className="font-mono font-bold bg-white border border-red-200 px-2 py-0.5 rounded">OS: {timelineModalItem.serviceRequestNumber}</span>
                                        )}
                                        {timelineModalItem.notificationNumber && (
                                            <span className="font-mono font-bold bg-white border border-red-200 px-2 py-0.5 rounded">Notif: {timelineModalItem.notificationNumber}</span>
                                        )}
                                        {timelineModalItem.patientDamage && (
                                            <span className="font-bold bg-red-600 text-white px-2 py-0.5 rounded">Dano ao Paciente Relatado</span>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* Filtros da Linha do Tempo (Abas de categoria + busca + período) */}
                            <div className="flex flex-col md:flex-row gap-2 items-stretch md:items-center justify-between pt-1">
                                <div className="flex flex-wrap gap-1.5">
                                    {[
                                        { id: 'all', label: `Todos (${unifiedAuditEvents.length})` },
                                        { id: 'movimentacao', label: `Movimentações (${auditData.movements.length})` },
                                        { id: 'pedido', label: `Pedidos & Pacientes (${auditData.requests.length})` },
                                        { id: 'corretiva', label: `Corretivas & Defeitos` },
                                        { id: 'preventiva', label: `Preventivas (${auditData.preventives.length})` }
                                    ].map(tab => (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            onClick={() => setAuditCategoryFilter(tab.id)}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                                auditCategoryFilter === tab.id
                                                    ? 'bg-purple-600 text-white shadow-sm'
                                                    : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'
                                            }`}
                                        >
                                            {tab.label}
                                        </button>
                                    ))}
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    <div className="relative flex-1 md:w-52">
                                        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 z-20 pointer-events-none" />
                                        <input
                                            type="text"
                                            className="input py-1.5 pl-8 text-xs bg-white"
                                            placeholder="Buscar paciente, MV, setor, OS..."
                                            value={auditSearch}
                                            onChange={(e) => setAuditSearch(e.target.value)}
                                        />
                                    </div>
                                    <input type="date" title="Data inicial" className="input py-1.5 px-2 text-xs w-auto bg-white"
                                        value={auditStartDate} onChange={(e) => setAuditStartDate(e.target.value)} />
                                    <input type="date" title="Data final" className="input py-1.5 px-2 text-xs w-auto bg-white"
                                        value={auditEndDate} onChange={(e) => setAuditEndDate(e.target.value)} />
                                </div>
                            </div>
                        </div>

                        {/* Corpo da Linha do Tempo (Cards Horizontais Claros para Auditoria) */}
                        <div className="flex-1 overflow-y-auto p-5 bg-white">
                            {isLoadingTimeline ? (
                                <div className="py-16 text-center text-gray-400 font-medium">
                                    Consolidando histórico completo de movimentações, pedidos, corretivas e preventivas...
                                </div>
                            ) : filteredAuditEvents.length === 0 ? (
                                <div className="py-16 text-center text-gray-400 border-2 border-dashed border-gray-200 rounded-xl">
                                    <Clock size={40} className="mx-auto mb-3 opacity-25" />
                                    <p className="font-semibold text-gray-500">Nenhum evento encontrado para este equipamento com os filtros atuais.</p>
                                </div>
                            ) : (
                                <div className="space-y-3 relative pl-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-gray-200">
                                    {filteredAuditEvents.map(ev => {
                                        const styleByCategory = {
                                            movimentacao: { dot: 'bg-purple-600', border: 'border-purple-200', badge: 'bg-purple-100 text-purple-800', icon: MapPin, label: 'Movimentação' },
                                            pedido: { dot: 'bg-blue-600', border: 'border-blue-200', badge: 'bg-blue-100 text-blue-800', icon: ClipboardList, label: 'Pedido / Paciente' },
                                            corretiva: { dot: 'bg-red-600', border: 'border-red-200', badge: 'bg-red-100 text-red-800', icon: Wrench, label: 'Corretiva / Ocorrência' },
                                            preventiva: { dot: 'bg-emerald-600', border: 'border-emerald-200', badge: 'bg-emerald-100 text-emerald-800', icon: CalendarClock, label: 'Preventiva' }
                                        }[ev.category] || { dot: 'bg-gray-500', border: 'border-gray-200', badge: 'bg-gray-100 text-gray-700', icon: Activity, label: 'Evento' };

                                        const EvIcon = styleByCategory.icon;

                                        return (
                                            <div key={ev.id} className="relative">
                                                <span className={`absolute -left-[22px] top-4 w-4 h-4 rounded-full border-2 border-white shadow ${styleByCategory.dot}`} />
                                                <div className={`rounded-xl border ${styleByCategory.border} bg-white p-4 shadow-sm hover:shadow-md transition-shadow`}>
                                                    {/* Topo do Card */}
                                                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b border-gray-100">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${styleByCategory.badge}`}>
                                                                <EvIcon size={12} /> {styleByCategory.label}
                                                            </span>
                                                            <h4 className="font-bold text-sm text-gray-800">{ev.title}</h4>
                                                            {ev.pedidoStatus && (
                                                                <span className="text-[11px] font-semibold bg-gray-100 text-gray-700 px-2 py-0.5 rounded border border-gray-200">
                                                                    {ev.pedidoStatus}
                                                                </span>
                                                            )}
                                                            {ev.isUrgent && (
                                                                <span className="text-[11px] font-bold bg-red-600 text-white px-2 py-0.5 rounded">EMERGÊNCIA</span>
                                                            )}
                                                            {ev.osNumero && (
                                                                <span className="font-mono text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded">
                                                                    OS: {ev.osNumero}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            {ev.durationLabel && ev.durationLabel !== '-' && (
                                                                <span className="inline-flex items-center gap-1 text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-lg">
                                                                    <Clock size={12} /> Tempo: {ev.durationLabel}
                                                                </span>
                                                            )}
                                                            <time className="font-mono text-xs font-bold text-gray-600 bg-gray-100 px-2.5 py-0.5 rounded-lg">
                                                                {formatDateTimeBR(ev.timestamp)}
                                                            </time>
                                                        </div>
                                                    </div>

                                                    {/* Grid de Dados Estruturados */}
                                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                                                        {/* Coluna 1: Localização / Fluxo / Datas */}
                                                        <div className="bg-gray-50 p-2.5 rounded-lg border border-gray-100 space-y-1">
                                                            {ev.origin ? (
                                                                <>
                                                                    <div className="text-[10px] font-bold text-gray-400 uppercase">Trajeto</div>
                                                                    <div className="flex items-center gap-1.5 font-bold text-gray-800 flex-wrap">
                                                                        <span>{ev.origin}</span>
                                                                        <ArrowRight size={13} className="text-purple-500 shrink-0" />
                                                                        <span className="text-purple-700">{ev.destination}</span>
                                                                    </div>
                                                                </>
                                                            ) : ev.sector ? (
                                                                <>
                                                                    <div className="text-[10px] font-bold text-gray-400 uppercase">Setor / Unidade</div>
                                                                    <div className="font-bold text-blue-800">{ev.sector}</div>
                                                                    {ev.requestedAt && (
                                                                        <div className="text-[11px] text-gray-500">Solicitado: {formatDateTimeBR(ev.requestedAt)}</div>
                                                                    )}
                                                                    {ev.fulfilledAt && (
                                                                        <div className="text-[11px] text-emerald-700">Atendido/Entregue: {formatDateTimeBR(ev.fulfilledAt)}</div>
                                                                    )}
                                                                </>
                                                            ) : ev.mesRef ? (
                                                                <>
                                                                    <div className="text-[10px] font-bold text-gray-400 uppercase">Cronograma Preventiva</div>
                                                                    <div className="font-bold text-gray-800">Mês Ref: {ev.mesRef}</div>
                                                                    {ev.agendadoEm && <div className="text-[11px] text-gray-500">Agend.: {formatDateTimeBR(ev.agendadoEm)}</div>}
                                                                    {ev.segregadoEm && <div className="text-[11px] text-purple-700">Segr.: {formatDateTimeBR(ev.segregadoEm)}</div>}
                                                                    {ev.enviadoEm && <div className="text-[11px] text-blue-700">Eng.: {formatDateTimeBR(ev.enviadoEm)}</div>}
                                                                    {ev.concluidoEm && <div className="text-[11px] text-emerald-700">Concl.: {formatDateTimeBR(ev.concluidoEm)}</div>}
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <div className="text-[10px] font-bold text-gray-400 uppercase">Retorno de Manutenção</div>
                                                                    <div className="font-bold text-emerald-700 flex items-center gap-1">
                                                                        <CheckCircle size={13} /> Retorno registrado para CEIC
                                                                    </div>
                                                                </>
                                                            )}
                                                        </div>

                                                        {/* Coluna 2: Solicitante / Entrega / Recebimento */}
                                                        <div className="bg-gray-50 p-2.5 rounded-lg border border-gray-100 space-y-1">
                                                            <div className="text-[10px] font-bold text-gray-400 uppercase flex items-center gap-1">
                                                                <User size={11} /> Solicitante / Responsáveis
                                                            </div>
                                                            {ev.requester && (
                                                                <div className="text-gray-800">
                                                                    <strong>Solicitante:</strong> {ev.requester}
                                                                    {ev.requesterRamal && ev.requesterRamal !== '-' ? ` (R: ${ev.requesterRamal})` : ''}
                                                                </div>
                                                            )}
                                                            {ev.responsible && (
                                                                <div className="text-gray-700">
                                                                    <strong>Movimentação/Entrega:</strong> {ev.responsible}
                                                                </div>
                                                            )}
                                                            {ev.returner && (
                                                                <>
                                                                    <div className="text-gray-800"><strong>Devolvido por (Técnico):</strong> {ev.returner}</div>
                                                                    <div className="text-gray-700"><strong>Recebido por (CEIC):</strong> {ev.receiver}</div>
                                                                </>
                                                            )}
                                                            {ev.entreguePor && (
                                                                <div className="text-gray-700"><strong>Envio:</strong> {ev.entreguePor} ➔ {ev.retiradoPor || '-'}</div>
                                                            )}
                                                            {ev.devolvidoPor && (
                                                                <div className="text-gray-700"><strong>Retorno:</strong> {ev.devolvidoPor} ➔ {ev.recebidoPor || '-'}</div>
                                                            )}
                                                            {!ev.requester && !ev.responsible && !ev.returner && !ev.entreguePor && (
                                                                <div className="text-gray-500">{ev.agendadoPor ? `Agendado por: ${ev.agendadoPor}` : 'Não informado'}</div>
                                                            )}
                                                        </div>

                                                        {/* Coluna 3: Paciente / Leito / Acessórios */}
                                                        <div className="bg-gray-50 p-2.5 rounded-lg border border-gray-100 space-y-1">
                                                            <div className="text-[10px] font-bold text-gray-400 uppercase">Paciente / Detalhes</div>
                                                            {(ev.patientName && ev.patientName !== '-') || (ev.patientMv && ev.patientMv !== '-') ? (
                                                                <>
                                                                    <div className="font-bold text-gray-800">{ev.patientName || 'Paciente não informado'}</div>
                                                                    <div className="text-gray-600 font-mono">
                                                                        MV: {ev.patientMv || '-'} {ev.patientBed && ev.patientBed !== '-' ? `| Leito: ${ev.patientBed}` : ''}
                                                                    </div>
                                                                </>
                                                            ) : (
                                                                <div className="text-gray-400">Sem vínculo de paciente neste evento</div>
                                                            )}
                                                            {ev.accessories && (
                                                                <div className="text-[11px] text-teal-800 bg-teal-50 border border-teal-100 px-2 py-1 rounded mt-1">
                                                                    <strong>Detalhes:</strong> {ev.accessories}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* Rodapé de Ocorrência / Defeito / Observações */}
                                                    {ev.defectOrObs && (
                                                        <div className={`mt-3 p-2.5 rounded-lg text-xs border flex items-start gap-2 ${
                                                            ev.isAlert
                                                                ? 'bg-red-50 border-red-200 text-red-800'
                                                                : 'bg-slate-50 border-slate-200 text-slate-700'
                                                        }`}>
                                                            {ev.isAlert && <AlertTriangle size={14} className="text-red-600 shrink-0 mt-0.5" />}
                                                            <div>
                                                                <strong>{ev.isAlert ? 'Ocorrência / Defeito: ' : 'Observações: '}</strong>
                                                                {ev.defectOrObs}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default AdminFleetCRUD;
