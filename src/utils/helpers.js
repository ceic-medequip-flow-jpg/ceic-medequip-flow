import { EQUIPMENT_ALIASES } from '../constants/catalog';

export const pad2 = (n) => String(n).padStart(2, '0');

export const trimText = (s) => String(s ?? '').trim();

export const DEBUG_LOGS = false;

export const normText = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

export const normUpper = (s) => normText(s).toUpperCase();

export const normLower = (s) => normText(s).toLowerCase();

export const sameText = (a, b) => normUpper(a) === normUpper(b);

export const splitTagList = (value) => String(value ?? '').split(',').map(normUpper).filter(Boolean);

export const isTevCompressorType = (type) => ['COMPRESSOR PARA TERAPIA VASCULAR', 'COMPRESSOR VASCULAR'].includes(normUpper(type));

export const getEquipmentAliases = (label) => EQUIPMENT_ALIASES[normUpper(label)] || [];

export const normalizeEquipmentTypeForDb = (value) => {
    const raw = String(value ?? '').trim();
    const key = normUpper(raw);
    const canonicalMap = {
        'MONITOR MULTIPARAMETRICO': 'MONITOR MULTIPARAMÉTRICO',
        'MANOVACUOMETRO': 'MANOVACUÔMETRO',
        'BOMBA DE TERAPIA A VACUO': 'EQUIPAMENTO DE TERAPIA À VÁCUO'
    };
    return canonicalMap[key] || raw;
};

export const mapPedido = (raw) => {
    if (!raw) return null;
    return {
        ...raw,
        id: raw.id || '',
        status: normLower(raw.status || raw.Status || 'pending'),
        kind: raw.kind || 'solicitacao',
        equipmentType: normUpper(raw.equipment_type || raw.equipmentType || raw.equipmenttype || raw["equipmentType"] || raw["equipmenttype"] || raw.tipo_equipamento || 'NÃO INFORMADO'),
        equipmentTag: normUpper(raw.equipment_tag || raw.equipmentTag || raw.equipmenttag || raw["equipmentTag"] || raw["equipmenttag"] || ''),
        sector: trimText(raw.sector || raw.Sector || raw.setor || raw.unit || raw.Unit || raw.unidade || ''),
        unit: trimText(raw.unit || raw.Unit || raw.unidade || raw.sector || raw.Sector || raw.setor || ''),
        patientName: trimText(raw.patient_name || raw.patientName || raw.patientname || raw.nome_paciente || 'Não Informado'),
        patient_mv: trimText(raw.patient_mv || raw.patient_mv || raw.patientmv || raw.mv || raw.registro_mv || '000000'),
        patientBed: trimText(raw.patient_bed || raw.patientBed || raw.patientbed || raw.leito || ''),
        requesterName: trimText(raw.requester_name || raw.requesterName || raw.requestername || raw.solicitante || 'ANÔNIMO'),
        requesterBadge: trimText(raw.requester_badge || raw.requesterBadge || raw.requesterbadge || raw.matricula || '00000'),
        requester_ramal: raw.requester_ramal || raw.requesterRamal || '',
        problem_reported: raw.problem_reported || false,
        problem_description: trimText(raw.problem_description || ''),
        accessories: Array.isArray(raw.accessories) ? raw.accessories : (raw.accessories ? [raw.accessories] : []),
        isUrgent: !!(raw.is_urgent || raw.isUrgent || raw.isurgent),
        isWaitlisted: !!(raw.is_waitlisted || raw.isWaitlisted || raw.iswaitlisted || raw.status === 'waitlisted'),
        waitlistTime: raw.waitlist_time || raw.waitlistTime || raw.waitlisttime || null,
        extension: raw.extension || '-',
        notificationMessage: raw.notification_message || raw.notificationMessage || raw.notificationmessage || null,
        notificationType: raw.notification_type || raw.notificationType || raw.notificationtype || null,
        notificationTime: raw.notification_time || raw.notificationTime || raw.notificationtime || null,
        fulfilledAt: raw.fulfilled_at || raw.fulfilledAt || raw.fulfilledat || null,
        transfer_to: raw.transfer_to || raw.transferTo || raw.transferto || null,
        timestamp: raw.timestamp || raw.created_at || raw.createdAt || raw.createdat || null,
        catalogo_equipamentos: raw.catalogo_equipamentos || null,
        cancelName: raw.cancel_name || raw.cancelName || raw.cancelname || null,
        cancelBadge: raw.cancel_badge || raw.cancelBadge || raw.cancelbadge || null,
        cancelReason: raw.cancel_reason || raw.cancelReason || raw.cancelreason || null,
        tevPriority: raw.tev_priority != null ? Number(raw.tev_priority) : (raw.tevPriority != null ? Number(raw.tevPriority) : null),
        tevGroup: raw.tev_group || raw.tevGroup || null,
        claimedBy: raw.claimed_by || raw.claimedBy || raw.claimedby || null
    };
};

export const parseMaintenanceNotes = (notesStr) => {
    const raw = String(notesStr || '').trim();
    if (!raw) {
        return {
            defect: '',
            notificationNumber: null,
            unitNotified: false,
            serviceRequestNumber: null,
            patientDamage: null
        };
    }

    const parts = raw.split(/\s*\|\s*/).map(p => p.trim()).filter(Boolean);
    const defectParts = [];
    let notificationNumber = null;
    let unitNotified = false;
    let serviceRequestNumber = null;
    let patientDamage = null;

    parts.forEach(part => {
        const notifMatch = part.match(/^Notificado\s*\(N[º°o]?:\s*(.+?)\)$/i) || part.match(/^Notifica[çc][ãa]o:\s*(.+)$/i);
        const osMatch = part.match(/^OS:\s*(.+)$/i) || part.match(/^Req\.?\s*Servi[çc]o:\s*(.+)$/i);
        const danoExplicitMatch = part.match(/^Dano(?:\s+ao\s+paciente)?:\s*(SIM|N[ÃA]O)$/i);

        if (notifMatch) {
            const val = notifMatch[1].trim();
            unitNotified = true;
            if (val && val.toUpperCase() !== 'N/A' && val !== '-') {
                notificationNumber = val;
            }
        } else if (osMatch) {
            const val = osMatch[1].trim();
            if (val && val.toUpperCase() !== 'N/A' && val !== '-') {
                serviceRequestNumber = val;
            }
        } else if (danoExplicitMatch) {
            patientDamage = normUpper(danoExplicitMatch[1]) === 'SIM';
        } else if (/^Danos?\s+ao\s+paciente$/i.test(part)) {
            patientDamage = true;
        } else {
            defectParts.push(part.replace(/^Defeito:\s*/i, '').trim());
        }
    });

    return {
        defect: defectParts.filter(Boolean).join(' | '),
        notificationNumber,
        unitNotified,
        serviceRequestNumber,
        patientDamage
    };
};

export const buildMaintenanceNotes = ({ defectDescription, notificationNumber, serviceRequestNumber, patientDamage }) => {
    const parts = [];
    const cleanDefect = trimText(defectDescription);
    if (cleanDefect) parts.push(`Defeito: ${cleanDefect}`);
    if (patientDamage === true) parts.push('Dano: SIM');
    else if (patientDamage === false) parts.push('Dano: NÃO');
    const cleanNotif = trimText(notificationNumber);
    if (cleanNotif) parts.push(`Notificado (Nº: ${cleanNotif})`);
    const cleanOs = trimText(serviceRequestNumber);
    if (cleanOs) parts.push(`OS: ${cleanOs}`);
    return parts.join(' | ');
};

export const mapEquip = (raw) => {
    if (!raw) return null;
    const location = trimText(raw.location || raw.Location || 'CEIC');
    const model = trimText(raw.model || raw.Model || '');
    const specificLocation = trimText(raw.specific_location || raw.specificLocation || raw.specificlocation || raw.SpecificLocation || '');
    const transferTo = trimText(raw.transfer_to || raw.transferTo || raw.transferto || '');
    const transferToBed = trimText(raw.transfer_to_bed || raw.transferToBed || raw.transfertobed || '');
    const previousLocation = trimText(raw.previous_location || raw.previousLocation || raw.previouslocation || '');

    const rawMaintNotes = raw.maintenance_notes || raw.maintenanceNotes || null;
    const parsedNotes = parseMaintenanceNotes(rawMaintNotes);

    const notificationNumber = trimText(
        raw.notification_number || raw.notificationNumber || raw.notificationnumber || parsedNotes.notificationNumber || ''
    ) || null;
    const serviceRequestNumber = trimText(
        raw.service_request_number || raw.serviceRequestNumber || raw.servicerequestnumber || parsedNotes.serviceRequestNumber || ''
    ) || null;
    const unitNotified = Boolean(
        raw.unit_notified ?? raw.unitNotified ?? raw.unitnotified ?? (parsedNotes.unitNotified || Boolean(notificationNumber))
    );
    const patientDamage = Boolean(
        raw.patient_damage ?? raw.patientDamage ?? raw.patientdamage ?? (parsedNotes.patientDamage ?? false)
    );
    const defectDescription = trimText(
        raw.defect_description || raw.defectdescription || raw.defectDescription || parsedNotes.defect || rawMaintNotes || ''
    ) || null;

    return {
        ...raw,
        tag: normUpper(raw.tag || raw.TAG || raw["TAG"] || ''),
        type: normUpper(raw.type || raw.Equipamento || raw["Equipamento"] || ''),
        status: normLower(raw.status || raw.Status || 'available') || 'available',
        location,
        model,
        specificLocation: specificLocation || null,
        patient_mv: trimText(raw.patient_mv || raw.patient_mv || raw.patientmv || ''),
        patientName: trimText(raw.patient_name || raw.patientName || raw.patientname || ''),
        transferStatus: normLower(raw.transfer_status || raw.transferStatus || raw.transferstatus || raw.TransferStatus || '') || null,
        transferTo: transferTo || null,
        transferToBed: transferToBed || null,
        transferRejected: raw.transferRejected ?? raw.transferrejected ?? false,
        receivedBySector: raw.received_by_sector ?? raw.receivedBySector ?? raw.receivedbysector ?? null,
        previousLocation: previousLocation || null,
        in_use_since: raw.in_use_since || raw.inUseSince || raw.in_use_since || raw.inusesince || null,
        returnDate: raw.return_date || raw.returnDate || raw.returndate || null,
        lastCleaned: raw.last_cleaned || raw.lastCleaned || raw.lastcleaned || null,
        notificationNumber,
        serviceRequestNumber,
        unitNotified,
        patientDamage,
        defectDescription,
        maintenance_notes: rawMaintNotes,
        preventiveScheduled: Boolean(raw.preventive_scheduled ?? raw.preventiveScheduled ?? raw.preventivescheduled ?? false),
        preventiveScheduledAt: raw.preventive_scheduled_at || raw.preventiveScheduledAt || raw.preventivescheduledat || null,
        preventiveSegregatedAt: raw.preventive_segregated_at || raw.preventiveSegregatedAt || raw.preventivesegregatedat || null,
    };
};

export function formatElapsed(iso) {
    if (!iso) return '-';
    const ms = Date.now() - new Date(iso).getTime();
    if (ms < 0) return '-';
    const mins = Math.floor(ms / 60000);
    const h = Math.floor(mins / 60);
    const d = Math.floor(h / 24);
    const hh = h % 24;
    const mm = mins % 60;
    if (d > 0) return `${d}d ${pad2(hh)}h`;
    return `${pad2(h)}h ${pad2(mm)}m`;
}

export const formatItemLocation = (item) => {
    if (!item || !item.location) return '-';
    if (sameText(item.location, 'CEIC')) {
        return item.status === 'available' ? 'CEIC (Disponível)' : `CEIC (${item.status || 'Disponível'})`;
    }

    const locStr = item.specificLocation ? `${item.location} - ${item.specificLocation}` : item.location;
    if (item.status === 'pickup_requested') {
        return `${locStr} (Devolução Solicitada)`;
    }
    return `Alocado: ${locStr}`;
};

export const getCategoryForType = (typeStr) => {
    if (!typeStr) return 'GERAIS';
    const t = normUpper(typeStr);
    if (t.includes('TRANSPORTE')) return 'TRANSPORTE';
    if (['VENTILADOR PULMONAR', 'GERADOR DE FLUXO', 'OXIDO NITRICO', 'APENAS ACESSORIOS'].some(v => t.includes(v))) return 'VENTILATORIA';
    return 'GERAIS';
};

export const getSlaInfo = (req) => {
    if (req.kind === 'return_pickup') return { ms: 7200000, secs: 7200, label: '2h (Recolhimento)' };

    let isPickup = false;
    if (req.notificationType === 'pickup') {
        isPickup = true;
    } else if (req.notificationType === 'delivery') {
        isPickup = false;
    } else {
        const reqCat = getCategoryForType(req.equipmentType);
        isPickup = (reqCat === 'GERAIS');
    }

    if (isPickup) {
        return { ms: 7200000, secs: 7200, label: '2h (Retirada na CEIC)' };
    } else {
        return req.isUrgent
            ? { ms: 900000, secs: 900, label: '15min (Emergência)' }
            : { ms: 1200000, secs: 1200, label: '20min (Rotina)' };
    }
};

export const getModelSortKey = (modelName) => {
    const m = String(modelName || '').toUpperCase();
    if (m.includes('CELULA') || m.includes('CÉLULA')) return 'CAPNOGRAFIA_3';
    if (m.includes('CABO')) return 'CAPNOGRAFIA_2';
    if (m.includes('MODULO') || m.includes('MÓDULO')) return 'CAPNOGRAFIA_1';
    return m;
};
