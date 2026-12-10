import { useState, useMemo, useEffect } from 'react';
import {
    ArrowUpRight,
    AlertCircle,
    Send,
    User,
    UserCheck,
    UserPlus,
    MapPin,
    Clock,
    Package,
    Link2,
    ArrowRight,
    CheckCircle2,
    X
} from 'lucide-react';
import { SearchDropdown } from '../../components/SharedUI';
import { normUpper, sameText, splitTagList, formatElapsed } from '../../utils/helpers';

export const AdminRemanejamento = ({
    inventory = [],
    requests = [],
    onRemanejamento,
    showNotification,
    unidades = []
}) => {
    const [selectedTag, setSelectedTag] = useState('');
    const [selectedPairedTags, setSelectedPairedTags] = useState([]);
    const [destinationSector, setDestinationSector] = useState('');
    const [destinationBed, setDestinationBed] = useState('');
    const [changePatient, setChangePatient] = useState(false);
    const [patientName, setPatientName] = useState('');
    const [patientMv, setPatientMv] = useState('');
    const [collaboratorName, setCollaboratorName] = useState('');
    const [collaboratorBadge, setCollaboratorBadge] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Equipamentos atualmente em uso (e que não estão aguardando aceite de outro remanejamento)
    const inUseEquipments = useMemo(() => {
        return (inventory || [])
            .filter(i =>
                ['in_use', 'allocated'].includes(i.status) &&
                i.transferStatus !== 'in_transit' &&
                !sameText(i.location, 'CEIC')
            )
            .sort((a, b) => String(a.tag || '').localeCompare(String(b.tag || '')));
    }, [inventory]);

    // Equipamentos já em trânsito aguardando confirmação na aba de pedidos do setor
    const inTransitEquipments = useMemo(() => {
        return (inventory || [])
            .filter(i => i.transferStatus === 'in_transit' && i.transferTo)
            .map(eq => {
                const pendingReq = (requests || []).find(
                    r => r.status === 'in_transfer' && splitTagList(r.equipmentTag).includes(normUpper(eq.tag))
                );
                return {
                    ...eq,
                    pendingReq
                };
            });
    }, [inventory, requests]);

    // Mapa auxiliar de unidades para exibir nome completo do setor
    const unitNameMap = useMemo(() => {
        const map = {};
        (unidades || []).forEach(u => {
            if (u.login) {
                map[normUpper(u.login)] = u.nome || u.name || u.login;
            }
        });
        return map;
    }, [unidades]);

    // Unidades assistenciais elegíveis como destino
    const destinationUnits = useMemo(() => {
        return (unidades || []).filter(u => u.login && !sameText(u.login, 'CEIC'));
    }, [unidades]);

    // Equipamento selecionado
    const selectedEquipment = useMemo(() => {
        if (!selectedTag) return null;
        return (inventory || []).find(i => normUpper(i.tag) === normUpper(selectedTag)) || null;
    }, [inventory, selectedTag]);

    // Último pedido relacionado à TAG selecionada (fallback para dados do paciente/leito original)
    const latestRelatedRequest = useMemo(() => {
        if (!selectedEquipment) return null;
        const targetTag = normUpper(selectedEquipment.tag);
        const matching = (requests || [])
            .filter(r =>
                splitTagList(r.equipmentTag).includes(targetTag) &&
                ['delivered', 'approved', 'aprovado', 'in_transfer', 'completed'].includes(r.status)
            )
            .sort((a, b) => {
                const ta = new Date(a.fulfilledAt || a.timestamp || 0).getTime();
                const tb = new Date(b.fulfilledAt || b.timestamp || 0).getTime();
                return tb - ta;
            });
        return matching[0] || null;
    }, [selectedEquipment, requests]);

    // Dados consolidados do paciente original (1º destino) e origem atual
    const originalInfo = useMemo(() => {
        if (!selectedEquipment) return null;
        const rawReqPatient =
            latestRelatedRequest?.patientName && latestRelatedRequest.patientName !== 'Não Informado'
                ? latestRelatedRequest.patientName
                : '';
        const rawReqMv =
            latestRelatedRequest?.patient_mv && latestRelatedRequest.patient_mv !== '000000'
                ? latestRelatedRequest.patient_mv
                : '';

        const sectorCode = selectedEquipment.location || '';
        const sectorLabel = unitNameMap[normUpper(sectorCode)]
            ? `${sectorCode} - ${unitNameMap[normUpper(sectorCode)]}`
            : sectorCode || 'Não informado';

        return {
            sectorCode,
            sectorLabel,
            bed: selectedEquipment.specificLocation || latestRelatedRequest?.patientBed || '',
            patientName: selectedEquipment.patientName || rawReqPatient || '',
            patientMv: selectedEquipment.patient_mv || rawReqMv || '',
            inUseSince: selectedEquipment.in_use_since || latestRelatedRequest?.fulfilledAt || latestRelatedRequest?.timestamp || null
        };
    }, [selectedEquipment, latestRelatedRequest, unitNameMap]);

    // Detecta acessórios/kits pareados ao equipamento selecionado no mesmo setor
    const pairedItems = useMemo(() => {
        if (!selectedEquipment) return [];
        const t = normUpper(selectedEquipment.type);
        const sameSectorPool = (inventory || []).filter(
            e =>
                normUpper(e.tag) !== normUpper(selectedEquipment.tag) &&
                sameText(e.location, selectedEquipment.location) &&
                ['in_use', 'allocated'].includes(e.status) &&
                e.transferStatus !== 'in_transit'
        );

        const isLinked = (candidate) => {
            const linkedInReq = (requests || []).some(
                r =>
                    ['delivered', 'approved', 'aprovado', 'in_transfer'].includes(r.status) &&
                    splitTagList(r.equipmentTag).includes(normUpper(selectedEquipment.tag)) &&
                    splitTagList(r.equipmentTag).includes(normUpper(candidate.tag))
            );
            const samePatientMv =
                Boolean(selectedEquipment.patient_mv) &&
                Boolean(candidate.patient_mv) &&
                sameText(selectedEquipment.patient_mv, candidate.patient_mv);
            return linkedInReq || samePatientMv;
        };

        const found = [];
        if (t === 'VENTILADOR PULMONAR INVASIVO') {
            const cassete = sameSectorPool.find(e => normUpper(e.type).includes('CASSETE EXPIRAT') && isLinked(e));
            if (cassete) found.push(cassete);
        }
        if (t === 'VENTILADOR PULMONAR INVASIVO' || t === 'ALTO FLUXO') {
            const umid = sameSectorPool.find(e => normUpper(e.type) === 'UMIDIFICADOR' && isLinked(e));
            if (umid) found.push(umid);
        }
        if (t === 'MONITOR DE TRANSPORTE') {
            const mod = sameSectorPool.find(e => normUpper(e.type) === 'MODULO MULTIPARAMETRICO' && isLinked(e));
            if (mod) found.push(mod);
        }
        if (t === 'MODULO DE CAPNOGRAFIA') {
            const cabo = sameSectorPool.find(e => normUpper(e.type) === 'CABO DE CAPNOGRAFIA' && isLinked(e));
            if (cabo) found.push(cabo);
            const celula = sameSectorPool.find(e => normUpper(e.type) === 'CELULA DE CAPNOGRAFIA' && isLinked(e));
            if (celula) found.push(celula);
        }
        return found;
    }, [selectedEquipment, inventory, requests]);

    // Sincroniza campos quando uma nova TAG é selecionada
    useEffect(() => {
        if (!selectedEquipment || !originalInfo) {
            setSelectedPairedTags([]);
            setChangePatient(false);
            setPatientName('');
            setPatientMv('');
            return;
        }
        setSelectedPairedTags(pairedItems.map(p => p.tag));
        setChangePatient(false);
        setPatientName(originalInfo.patientName);
        setPatientMv(originalInfo.patientMv);
    }, [selectedTag]); // eslint-disable-line react-hooks/exhaustive-deps

    // Atualiza seleção de pareados caso pairedItems mude para a mesma tag
    useEffect(() => {
        if (selectedEquipment) {
            setSelectedPairedTags(pairedItems.map(p => p.tag));
        }
    }, [pairedItems.map(p => p.tag).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleTogglePatientMode = (shouldChange) => {
        setChangePatient(shouldChange);
        if (shouldChange) {
            setPatientName('');
            setPatientMv('');
        } else if (originalInfo) {
            setPatientName(originalInfo.patientName);
            setPatientMv(originalInfo.patientMv);
        }
    };

    const togglePairedTag = (tag) => {
        setSelectedPairedTags(prev =>
            prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
        );
    };

    const isDestinationSurgical = useMemo(() => {
        if (!destinationSector) return false;
        const unitObj = unidades?.find(u => sameText(u.login, destinationSector));
        const unitName = normUpper(unitObj?.nome || unitObj?.name || '');
        const code = normUpper(destinationSector);
        return unitName.includes('CIRURG') || code === '09B2' || code.startsWith('CC_BLOCO');
    }, [destinationSector, unidades]);

    const resetForm = () => {
        setSelectedTag('');
        setSelectedPairedTags([]);
        setDestinationSector('');
        setDestinationBed('');
        setChangePatient(false);
        setPatientName('');
        setPatientMv('');
        setCollaboratorName('');
        setCollaboratorBadge('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!selectedTag || !selectedEquipment) {
            showNotification('error', 'Selecione um equipamento em uso pela TAG.');
            return;
        }
        if (!destinationSector) {
            showNotification('error', 'Selecione o setor de destino.');
            return;
        }
        if (changePatient && (!patientName.trim() || !patientMv.trim())) {
            showNotification('error', 'Informe o Nome e o Registro MV do novo paciente.');
            return;
        }
        if (!collaboratorName.trim() || !collaboratorBadge.trim()) {
            showNotification('error', 'Informe o Nome e a Matrícula de quem está movimentando o equipamento.');
            return;
        }

        const finalPatientName = changePatient
            ? patientName.trim()
            : (patientName.trim() || originalInfo?.patientName || '');
        const finalPatientMv = changePatient
            ? patientMv.trim()
            : (patientMv.trim() || originalInfo?.patientMv || '');

        setIsSubmitting(true);
        try {
            const ok = await onRemanejamento({
                tag: selectedEquipment.tag,
                pairedTags: selectedPairedTags,
                destination: destinationSector,
                destinationBed: destinationBed.trim(),
                changePatient,
                patientName: finalPatientName,
                patient_mv: finalPatientMv,
                originalPatientName: originalInfo?.patientName || '',
                originalPatientMv: originalInfo?.patientMv || '',
                collaboratorName: collaboratorName.trim(),
                collaboratorBadge: collaboratorBadge.trim()
            });
            if (ok !== false) {
                resetForm();
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="pb-20 animate-fade-in max-w-5xl mx-auto space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                    <Send className="text-purple-600" /> Remanejamento de Equipamentos
                </h2>
                <span className="text-xs font-bold px-3 py-1.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200 self-start sm:self-auto">
                    {inUseEquipments.length} equipamento(s) em uso elegíveis
                </span>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 sm:p-8">
                <div className="bg-purple-50 p-4 rounded-xl border border-purple-100 mb-6 flex items-start gap-3">
                    <AlertCircle className="text-purple-600 shrink-0 mt-0.5" size={20} />
                    <p className="text-sm text-purple-900 leading-relaxed">
                        Digite ou selecione a <strong>TAG de um equipamento em uso</strong> para visualizar os dados do
                        paciente atual e registrar o remanejamento para outro setor ou paciente. Ao confirmar, o equipamento
                        irá para a aba <strong>Meus Pedidos</strong> do setor de destino aguardando a confirmação de
                        recebimento com os dados atualizados.
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-8">
                    {/* ETAPA 1: SELEÇÃO DO EQUIPAMENTO EM USO */}
                    <div className="space-y-4">
                        <div className="flex items-center justify-between border-b pb-2">
                            <h3 className="font-bold text-gray-800 flex items-center gap-2">
                                <span className="w-6 h-6 rounded-full bg-purple-600 text-white text-xs flex items-center justify-center font-bold">1</span>
                                Equipamento em Uso
                            </h3>
                            {selectedTag && (
                                <button
                                    type="button"
                                    onClick={resetForm}
                                    className="text-xs font-semibold text-gray-500 hover:text-red-600 flex items-center gap-1 transition-colors"
                                >
                                    <X size={14} /> Limpar seleção
                                </button>
                            )}
                        </div>

                        <div>
                            <label className="label">Buscar Equipamento em Uso pela TAG *</label>
                            <SearchDropdown
                                value={selectedTag}
                                onChange={setSelectedTag}
                                options={inUseEquipments.map(e => ({
                                    value: e.tag,
                                    label: `${e.tag} - ${e.type}${e.model ? ` (${e.model})` : ''} | Setor: ${e.location || 'N/D'}${e.patientName ? ` | Pac: ${e.patientName}` : ''}`
                                }))}
                                placeholder="Digite a TAG do equipamento em uso (ex: ECTV0123)..."
                                className="border-gray-300 h-[50px] font-medium"
                            />
                        </div>

                        {/* CARD COM DADOS DO PACIENTE ORIGINAL E LOCALIZAÇÃO ATUAL */}
                        {selectedEquipment && originalInfo && (
                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4 animate-fade-in">
                                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                                    <div className="flex items-center gap-2.5 flex-wrap">
                                        <span className="font-mono font-bold text-base bg-purple-700 text-white px-2.5 py-1 rounded-lg shadow-sm">
                                            {selectedEquipment.tag}
                                        </span>
                                        <div>
                                            <p className="font-bold text-gray-900 text-sm leading-tight">
                                                {selectedEquipment.type}
                                            </p>
                                            {selectedEquipment.model && (
                                                <p className="text-xs text-gray-500">{selectedEquipment.model}</p>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 text-xs">
                                        <span className="px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 font-bold">
                                            Em Uso
                                        </span>
                                        {originalInfo.inUseSince && (
                                            <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-600 font-medium flex items-center gap-1">
                                                <Clock size={12} /> {formatElapsed(originalInfo.inUseSince)}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div>
                                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2.5">
                                        Dados Atuais — Paciente Destinado Primeiro e Origem
                                    </p>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                        <div className="bg-white rounded-lg border border-slate-200 p-3">
                                            <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                                                <User size={12} className="text-purple-600" /> Paciente Atual
                                            </span>
                                            <p className="font-bold text-gray-900 text-sm mt-1 break-words">
                                                {originalInfo.patientName || (
                                                    <span className="text-gray-400 italic font-normal">Não informado</span>
                                                )}
                                            </p>
                                        </div>

                                        <div className="bg-white rounded-lg border border-slate-200 p-3">
                                            <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                                                <Package size={12} className="text-purple-600" /> Registro MV Atual
                                            </span>
                                            <p className="font-mono font-bold text-gray-900 text-sm mt-1">
                                                {originalInfo.patientMv || (
                                                    <span className="text-gray-400 italic font-sans font-normal">Não informado</span>
                                                )}
                                            </p>
                                        </div>

                                        <div className="bg-white rounded-lg border border-slate-200 p-3">
                                            <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                                                <MapPin size={12} className="text-purple-600" /> Setor Atual
                                            </span>
                                            <p className="font-bold text-gray-900 text-sm mt-1 break-words">
                                                {originalInfo.sectorLabel}
                                            </p>
                                        </div>

                                        <div className="bg-white rounded-lg border border-slate-200 p-3">
                                            <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                                                <MapPin size={12} className="text-purple-600" /> Leito / Sala Atual
                                            </span>
                                            <p className="font-bold text-gray-900 text-sm mt-1">
                                                {originalInfo.bed || (
                                                    <span className="text-gray-400 italic font-normal">Não informado</span>
                                                )}
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {pairedItems.length > 0 && (
                                    <div className="bg-indigo-50/70 border border-indigo-200 rounded-lg p-3.5">
                                        <p className="text-xs font-bold text-indigo-900 flex items-center gap-1.5 mb-2">
                                            <Link2 size={14} /> Itens vinculados a este equipamento no setor (enviar juntos):
                                        </p>
                                        <div className="flex flex-wrap gap-2">
                                            {pairedItems.map(pItem => {
                                                const checked = selectedPairedTags.includes(pItem.tag);
                                                return (
                                                    <label
                                                        key={pItem.tag}
                                                        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                                                            checked
                                                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                                                                : 'bg-white text-gray-700 border-gray-300 hover:border-indigo-400'
                                                        }`}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={() => togglePairedTag(pItem.tag)}
                                                            className="accent-indigo-600 rounded"
                                                        />
                                                        <span className="font-mono">{pItem.tag}</span>
                                                        <span>- {pItem.type}</span>
                                                    </label>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* ETAPA 2: PARA ONDE VAI O EQUIPAMENTO E DADOS DO PACIENTE */}
                    <div className="space-y-4">
                        <h3 className="font-bold text-gray-800 border-b pb-2 flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-purple-600 text-white text-xs flex items-center justify-center font-bold">2</span>
                            Destino do Equipamento e Paciente
                        </h3>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="label">Setor de Destino *</label>
                                <select
                                    className="input h-[50px]"
                                    value={destinationSector}
                                    onChange={e => setDestinationSector(e.target.value)}
                                    disabled={!selectedEquipment}
                                >
                                    <option value="">Selecione o setor de destino...</option>
                                    {destinationUnits.map(u => (
                                        <option key={u.login} value={u.login}>
                                            {u.login} - {u.nome || u.name}
                                            {selectedEquipment && sameText(u.login, selectedEquipment.location)
                                                ? ' (Setor Atual)'
                                                : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="label">
                                    {isDestinationSurgical ? 'Sala Cirúrgica de Destino' : 'Leito de Destino'}
                                </label>
                                <input
                                    type="text"
                                    className="input h-[50px]"
                                    value={destinationBed}
                                    onChange={e => setDestinationBed(e.target.value)}
                                    disabled={!selectedEquipment}
                                    placeholder={isDestinationSurgical ? 'Ex: Sala 03' : 'Ex: Leito 12'}
                                />
                            </div>
                        </div>

                        {/* OPÇÃO DE MANTER OU ALTERAR PACIENTE */}
                        <div className="pt-2 space-y-3">
                            <label className="label mb-1">Paciente no Destino</label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <button
                                    type="button"
                                    disabled={!selectedEquipment}
                                    onClick={() => handleTogglePatientMode(false)}
                                    className={`flex items-center gap-3 p-3.5 rounded-xl border-2 text-left transition-all ${
                                        !changePatient
                                            ? 'border-purple-600 bg-purple-50 text-purple-900 shadow-sm'
                                            : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
                                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                                >
                                    <UserCheck
                                        size={20}
                                        className={!changePatient ? 'text-purple-600 shrink-0' : 'text-gray-400 shrink-0'}
                                    />
                                    <div>
                                        <p className="font-bold text-sm">Manter mesmo paciente</p>
                                        <p className="text-xs opacity-80">O equipamento segue com o paciente atual</p>
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    disabled={!selectedEquipment}
                                    onClick={() => handleTogglePatientMode(true)}
                                    className={`flex items-center gap-3 p-3.5 rounded-xl border-2 text-left transition-all ${
                                        changePatient
                                            ? 'border-blue-600 bg-blue-50 text-blue-900 shadow-sm'
                                            : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
                                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                                >
                                    <UserPlus
                                        size={20}
                                        className={changePatient ? 'text-blue-600 shrink-0' : 'text-gray-400 shrink-0'}
                                    />
                                    <div>
                                        <p className="font-bold text-sm">Alterar paciente</p>
                                        <p className="text-xs opacity-80">Destinar o equipamento para outro paciente</p>
                                    </div>
                                </button>
                            </div>

                            <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl border ${
                                changePatient
                                    ? 'bg-blue-50/50 border-blue-200'
                                    : 'bg-gray-50/80 border-gray-200'
                            }`}>
                                <div>
                                    <label className="label">
                                        {changePatient ? 'Nome do Novo Paciente *' : 'Nome do Paciente (Mantido)'}
                                    </label>
                                    <input
                                        type="text"
                                        className={`input ${
                                            !changePatient && originalInfo?.patientName
                                                ? 'bg-gray-100 text-gray-600'
                                                : 'bg-white'
                                        }`}
                                        value={patientName}
                                        onChange={e => setPatientName(e.target.value)}
                                        disabled={!selectedEquipment}
                                        readOnly={!changePatient && Boolean(originalInfo?.patientName)}
                                        placeholder={
                                            changePatient
                                                ? 'Digite o nome completo do novo paciente'
                                                : 'Sem paciente cadastrado (opcional preencher)'
                                        }
                                    />
                                </div>
                                <div>
                                    <label className="label">
                                        {changePatient ? 'Registro MV do Novo Paciente *' : 'Registro MV (Mantido)'}
                                    </label>
                                    <input
                                        type="text"
                                        className={`input font-mono ${
                                            !changePatient && originalInfo?.patientMv
                                                ? 'bg-gray-100 text-gray-600'
                                                : 'bg-white'
                                        }`}
                                        value={patientMv}
                                        onChange={e => setPatientMv(e.target.value)}
                                        disabled={!selectedEquipment}
                                        readOnly={!changePatient && Boolean(originalInfo?.patientMv)}
                                        placeholder={
                                            changePatient
                                                ? 'Ex: 123456'
                                                : 'Sem MV cadastrado (opcional preencher)'
                                        }
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ETAPA 3: QUEM ESTÁ MOVIMENTANDO O EQUIPAMENTO */}
                    <div className="space-y-4">
                        <h3 className="font-bold text-gray-800 border-b pb-2 flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-purple-600 text-white text-xs flex items-center justify-center font-bold">3</span>
                            Responsável pela Movimentação
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="label">Nome de Quem Está Movimentando *</label>
                                <input
                                    type="text"
                                    className="input"
                                    value={collaboratorName}
                                    onChange={e => setCollaboratorName(e.target.value)}
                                    placeholder="Nome completo do colaborador"
                                />
                            </div>
                            <div>
                                <label className="label">Matrícula *</label>
                                <input
                                    type="text"
                                    className="input"
                                    value={collaboratorBadge}
                                    onChange={e => setCollaboratorBadge(e.target.value)}
                                    placeholder="Ex: 98765"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="pt-2">
                        <button
                            type="submit"
                            disabled={!selectedEquipment || isSubmitting}
                            className="w-full h-[52px] rounded-xl bg-purple-600 text-white font-bold hover:bg-purple-700 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg shadow-purple-200 transition-colors text-base sm:text-lg"
                        >
                            {isSubmitting ? 'Registrando Remanejamento...' : 'Confirmar Remanejamento'}
                            <ArrowUpRight size={20} />
                        </button>
                    </div>
                </form>
            </div>

            {/* PAINEL DE REMANEJAMENTOS AGUARDANDO RECEBIMENTO */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 bg-slate-50 border-b border-gray-200 flex items-center justify-between">
                    <h3 className="font-bold text-gray-800 flex items-center gap-2 text-base">
                        <CheckCircle2 className="text-purple-600" size={18} />
                        Remanejamentos em Trânsito (Aguardando Recebimento pelo Setor)
                    </h3>
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                        {inTransitEquipments.length} pendente(s)
                    </span>
                </div>

                {inTransitEquipments.length === 0 ? (
                    <div className="p-8 text-center text-gray-400 text-sm">
                        Nenhum equipamento aguardando confirmação de recebimento no momento.
                    </div>
                ) : (
                    <div className="divide-y divide-gray-100">
                        {inTransitEquipments.map(eq => {
                            const req = eq.pendingReq;
                            const destCode = eq.transferTo || req?.transfer_to || '-';
                            const destLabel = unitNameMap[normUpper(destCode)]
                                ? `${destCode} - ${unitNameMap[normUpper(destCode)]}`
                                : destCode;
                            const origLabel = unitNameMap[normUpper(eq.location)]
                                ? `${eq.location} - ${unitNameMap[normUpper(eq.location)]}`
                                : eq.location || '-';
                            const dispPatient =
                                (req?.patientName && req.patientName !== 'Não Informado' ? req.patientName : eq.patientName) || 'Não informado';
                            const dispMv =
                                (req?.patient_mv && req.patient_mv !== '000000' ? req.patient_mv : eq.patient_mv) || '-';
                            const dispBed = eq.transferToBed || req?.patientBed || '';

                            return (
                                <div key={eq.tag} className="p-4 hover:bg-gray-50 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="font-mono font-bold text-sm bg-purple-100 text-purple-900 px-2 py-0.5 rounded border border-purple-200">
                                                {eq.tag}
                                            </span>
                                            <span className="font-bold text-gray-800 text-sm">{eq.type}</span>
                                            {eq.model && <span className="text-xs text-gray-500">({eq.model})</span>}
                                        </div>
                                        <div className="flex items-center gap-2 text-xs text-gray-600 flex-wrap">
                                            <span className="font-semibold text-gray-700">{origLabel}</span>
                                            <ArrowRight size={14} className="text-purple-500 shrink-0" />
                                            <span className="font-bold text-purple-700">{destLabel}</span>
                                            {dispBed && (
                                                <span className="bg-purple-50 text-purple-800 px-1.5 py-0.5 rounded font-medium">
                                                    Leito/Sala: {dispBed}
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-3 text-xs text-gray-500 flex-wrap">
                                            <span className="flex items-center gap-1">
                                                <User size={12} /> Paciente: <strong className="text-gray-700">{dispPatient}</strong>
                                            </span>
                                            <span className="font-mono bg-gray-100 px-1.5 py-0.5 rounded">MV: {dispMv}</span>
                                            {req?.requesterName && req.requesterName !== 'ANÔNIMO' && (
                                                <span>
                                                    Movimentado por: <strong className="text-gray-700">{req.requesterName}</strong>
                                                    {req.requesterBadge ? ` (${req.requesterBadge})` : ''}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <span className="text-xs font-bold px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 self-start md:self-center shrink-0">
                                        Aguardando Aceite em Meus Pedidos
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
};

export default AdminRemanejamento;
