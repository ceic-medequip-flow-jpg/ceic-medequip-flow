import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Package, AlertTriangle, Tag, Clock, ClipboardList, BadgeCheck, MapPin, X, Send, Truck } from 'lucide-react';
import { normUpper, DEBUG_LOGS, getSlaInfo } from '../utils/helpers';
import { LiveTimer, UrgencyBadge, SearchDropdown } from './SharedUI';

export const PendingRequestCard = ({ req, inventory, onFulfill, showNotification, onProcessPickup, onCancel,
    onNotifyRequester, onClaimPickup }) => {
    const [typedTag, setTypedTag] = useState('');
    const [multiTags, setMultiTags] = useState({});
    const [isCancelling, setIsCancelling] = useState(false);
    const [isNotifying, setIsNotifying] = useState(false);
    const [cancelReason, setCancelReason] = useState('');
    const [cancelName, setCancelName] = useState('');
    const [cancelBadge, setCancelBadge] = useState('');



    const [availableTags, setAvailableTags] = useState([]);

    const isCapnografia = normUpper(req.equipmentType) === 'MODULO DE CAPNOGRAFIA + CABO' || normUpper(req.equipmentType) === 'MODULO DE CAPNOGRAFIA';
    const isAltoFluxo = normUpper(req.equipmentType) === 'ALTO FLUXO';
    const isInvasivo = normUpper(req.equipmentType) === 'VENTILADOR PULMONAR INVASIVO' || normUpper(req.equipmentType).includes('BACKUP - VENTILADOR MEC');
    const isMonitorTransporte = normUpper(req.equipmentType) === 'MONITOR DE TRANSPORTE';
    const isMultiTag = isCapnografia || isAltoFluxo || isInvasivo || isMonitorTransporte;

    let multiTagItemsList = [];
    const optionalMultiTagItems = new Set();
    if (isCapnografia) multiTagItemsList = ['MÓDULO DE CAPNOGRAFIA', 'CABO DE CAPNOGRAFIA', 'CÉLULA DE CAPNOGRAFIA'];
    if (isAltoFluxo) multiTagItemsList = ['ALTO FLUXO', 'UMIDIFICADOR'];
    if (isMonitorTransporte) {
        multiTagItemsList = ['MONITOR DE TRANSPORTE', 'MÓDULO MULTIPARAMÉTRICO'];
        optionalMultiTagItems.add('MÓDULO MULTIPARAMÉTRICO');
    }
    if (isInvasivo) {
        multiTagItemsList = ['VENTILADOR PULMONAR INVASIVO'];

        const ventTag = multiTags['VENTILADOR PULMONAR INVASIVO'];
        let needsCassete = false;
        if (ventTag) {
            const ventItem = (inventory || []).find(i => normUpper(i.tag) === normUpper(ventTag));
            if (ventItem) {
                const cleanModel = normUpper(ventItem.model || '').replace(/[\s-]/g, '');
                if (cleanModel.includes('SERVOI') || cleanModel.includes('SERVOS') || cleanModel.includes('SERVOC')) {
                    needsCassete = true;
                }
            }
        }

        if (needsCassete) {
            multiTagItemsList.push('CASSETE EXPIRATÓRIO');
        }

        const hasUmidificacaoAtiva = Array.isArray(req.accessories) && req.accessories.some(a => String(a || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes('UMIDIFICACAO ATIVA'));
        if (hasUmidificacaoAtiva) multiTagItemsList.push('UMIDIFICADOR');
    }


    useEffect(() => {
        if (!req.equipmentType || req.kind === 'return_pickup') return;

        const equipmentsToSearch = isMultiTag ? multiTagItemsList.map(normUpper) : [normUpper(req.equipmentType)];
        const matchingInventory = (inventory || []).filter(item => item.status === 'available' && equipmentsToSearch.includes(normUpper(item.type)));

        if (isMultiTag) {
            const grouped = {};
            matchingInventory.forEach(item => {
                const itemType = normUpper(item.type);
                if (!grouped[itemType]) grouped[itemType] = [];
                grouped[itemType].push(normUpper(item.tag));
            });
            setAvailableTags(grouped);
        } else {
            setAvailableTags(matchingInventory.map(item => normUpper(item.tag)).filter(Boolean));
        }
    }, [req.equipmentType, req.kind, inventory, multiTagItemsList.join(',')]);

    const handleConfirm = () => {
        if (isMultiTag) {
            if (isMonitorTransporte && !(multiTags['MONITOR DE TRANSPORTE'] || '').trim()) {
                showNotification('error', 'Por favor, informe a TAG do Monitor de Transporte.');
                return;
            }
            const enteredTags = [];
            for (const item of multiTagItemsList) {
                const t = (multiTags[item] || '').trim().toUpperCase();
                if (t) {
                    enteredTags.push(t);
                }
            }
            if (enteredTags.length === 0) {
                showNotification('error', 'Por favor, informe pelo menos uma TAG para realizar o envio parcial ou completo.');
                return;
            }
            const requiredItems = multiTagItemsList.filter(item => !optionalMultiTagItems.has(item));
            const filledRequiredCount = requiredItems.filter(item => Boolean((multiTags[item] || '').trim())).length;
            if (filledRequiredCount < requiredItems.length) {
                if (!window.confirm(`Você não preencheu todas as TAGs obrigatórias do conjunto (preencheu ${filledRequiredCount} de ${requiredItems.length}).\n\nTem certeza que deseja enviar o kit INCOMPLETO?`)) {
                    return;
                }
            }
            const uniqueTags = new Set(enteredTags);
            if (uniqueTags.size !== enteredTags.length) {
                showNotification('error', 'Você informou TAGs duplicadas. Verifique os equipamentos.');
                return;
            }
            onFulfill(req, enteredTags);
            setMultiTags({});
        } else {
            const tag = typedTag.trim().toUpperCase();
            if (!tag) { showNotification('error', 'Por favor, informe a TAG.'); return; }
            onFulfill(req, tag);
            setTypedTag('');
        }
    };

    const confirmCancel = () => {
        if (!cancelReason.trim() || !cancelName.trim() || !cancelBadge.trim()) {
            showNotification('error', 'Preencha todos os campos para cancelar a solicitação.');
            return;
        }
        onCancel(req.id, { cancelReason, cancelName, cancelBadge });
        setIsCancelling(false);
        setCancelReason(''); setCancelName(''); setCancelBadge('');
    };

    const sendNotification = (type) => {
        let message = "";
        if (type === 'delivery') message = "Sua solicitação foi aceita, aguarde a entrega do equipamento na unidade.";
        else if (type === 'pickup') message = "Sua solicitação foi aceita, o equipamento já pode ser retirado na CEIC.";
        else if (type === 'unavailable') message = "Equipamento Indisponível no momento. Por favor, decida se deseja cancelar a solicitação ou aguardar na fila de espera.";

        onNotifyRequester(req.id, message, type);
        setIsNotifying(false);
    };

    const renderNotifyModal = () => {
        if (!isNotifying) return null;
        return createPortal(
            <div className="modal-overlay z-50">
                <div
                    className="bg-white p-6 rounded-2xl shadow-2xl max-w-sm w-full animate-fade-in border border-blue-100 max-h-[85vh] overflow-y-auto">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-bold text-blue-600 flex items-center gap-2">
                            <Send size={20} /> Notificar Solicitante
                        </h3>
                        <button onClick={() => setIsNotifying(false)} className="text-gray-400 hover:text-gray-600">
                            <X size={20} />
                        </button>
                    </div>

                    <p className="text-sm text-gray-600 mb-4">Selecione o tipo de notificação para enviar à unidade <strong
                        className="text-gray-800">{req.sector || req.unit}</strong> referente ao equipamento <strong
                            className="text-gray-800">{req.equipmentType}</strong>:</p>

                    <div className="space-y-3 mb-2">
                        <button onClick={() => sendNotification('delivery')} className="w-full text-left p-4 rounded-xl border border-blue-200 hover:border-blue-500 hover:bg-blue-50 transition-colors flex items-start gap-3 group">
                            <div className="bg-blue-100 p-2 rounded-lg group-hover:bg-blue-200">
                                <MapPin className="text-blue-700" size={20} />
                            </div>
                            <div>
                                <h4 className="font-bold text-gray-800 text-sm">Entregar na Unidade</h4>
                                <p className="text-xs text-gray-500 mt-1">Avisar que a CEIC vai entregar (Padrão para
                                    Ventiladores e Transporte).</p>
                            </div>
                        </button>

                        <button onClick={() => sendNotification('pickup')} className="w-full text-left p-4 rounded-xl border border-orange-200 hover:border-orange-500 hover:bg-orange-50 transition-colors flex items-start gap-3 group">
                            <div className="bg-orange-100 p-2 rounded-lg group-hover:bg-orange-200">
                                <Package className="text-orange-700" size={20} />
                            </div>
                            <div>
                                <h4 className="font-bold text-gray-800 text-sm">Retirar na CEIC</h4>
                                <p className="text-xs text-gray-500 mt-1">Avisar que a equipa deve vir buscar (Padrão para
                                    Gerais ou exceções).</p>
                            </div>
                        </button>

                        <button onClick={() => sendNotification('unavailable')} className="w-full text-left p-4 rounded-xl border border-red-200 hover:border-red-500 hover:bg-red-50 transition-colors flex items-start gap-3 group">
                            <div className="bg-red-100 p-2 rounded-lg group-hover:bg-red-200">
                                <AlertTriangle className="text-red-700" size={20} />
                            </div>
                            <div>
                                <h4 className="font-bold text-gray-800 text-sm">Equipamento Indisponível</h4>
                                <p className="text-xs text-gray-500 mt-1">Avisar que não há stock imediato e transferir a
                                    decisão para a unidade assistencial.</p>
                            </div>
                        </button>
                    </div>
                </div>
            </div>,
            document.body
        );
    };

    const renderCancelModal = () => {
        if (!isCancelling) return null;
        return createPortal(
            <div className="modal-overlay z-50">
                <div
                    className="bg-white p-6 rounded-2xl shadow-2xl max-w-sm w-full animate-fade-in border border-red-100 max-h-[85vh] overflow-y-auto">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-bold text-red-600 flex items-center gap-2">
                            <AlertTriangle size={20} /> Cancelar Solicitação
                        </h3>
                        <button onClick={() => setIsCancelling(false)} className="text-gray-400 hover:text-gray-600">
                            <X size={20} />
                        </button>
                    </div>

                    <div className="bg-red-50 p-3 rounded-lg mb-5 text-sm text-red-800 border border-red-100">
                        <p><span className="font-bold">ID:</span> {req.id}</p>
                        <p><span className="font-bold">Item:</span> {req.equipmentType}</p>
                    </div>

                    <div className="space-y-4 mb-6">
                        <div><label className="label text-gray-700">Motivo do cancelamento *</label><textarea
                            data-testid="cancel-reason-input" className="input border-gray-300 focus:border-red-500 focus:ring-red-500" rows="2"
                            value={cancelReason}
                            onChange={e => setCancelReason(e.target.value)} required placeholder="Ex: Paciente teve alta, duplicidade de pedido..."></textarea>
                        </div>
                        <div><label className="label text-gray-700">Seu Nome *</label><input type="text"
                            className="input border-gray-300 focus:border-red-500" value={cancelName} onChange={e =>
                                setCancelName(e.target.value)} placeholder="Nome do profissional" required /></div>
                        <div><label className="label text-gray-700">Sua Matrícula *</label><input type="text"
                            className="input border-gray-300 focus:border-red-500" value={cancelBadge} onChange={e =>
                                setCancelBadge(e.target.value)} placeholder="Ex: 12345" required /></div>
                    </div>

                    <div className="flex gap-3">
                        <button onClick={() => setIsCancelling(false)} className="flex-1 py-2.5 text-gray-600 font-bold bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors">Voltar</button>
                        <button data-testid="cancel-submit-button" onClick={confirmCancel}
                            className="flex-1 py-2.5 bg-red-600 text-white font-bold rounded-xl hover:bg-red-700 transition-colors shadow-lg shadow-red-200">Confirmar</button>
                    </div>
                </div>
            </div>,
            document.body
        );
    };

    const baseStyle = req.kind === 'return_pickup'
        ? (req.claimedBy ? 'border-l-4 border-purple-600 bg-purple-100 hover:bg-purple-200' : 'border-l-4 border-purple-500 hover:bg-purple-50 bg-white')
        : req.isWaitlisted
            ? 'bg-orange-50 border-l-4 border-orange-500'
            : 'hover:bg-blue-50 border-b border-gray-100';

    let timerVariantOp = 'pending';
    if (req.isWaitlisted) timerVariantOp = 'waitlist_op';
    else if (req.notificationTime) timerVariantOp = 'notified_op';

    if (DEBUG_LOGS) console.log('Filtro Estoque -> Pedido:', req.equipmentType, 'Total no Inventory:', inventory?.length);

    if (req.kind === 'return_pickup') {
        return (
            <>
                <div className={`p-4 transition-colors ${baseStyle}`} data-testid="pending-request-card">
                    <div className="flex justify-between items-start mb-2">
                        <div className="flex items-center flex-wrap gap-2">
                            <span className="text-sm font-bold text-gray-800">{req.equipmentType}</span>
                            {req.equipmentTag && (
                                <span className="font-mono font-bold bg-white px-2 py-0.5 text-xs text-gray-700 border border-gray-300 rounded shadow-sm">
                                    {req.equipmentTag}
                                </span>
                            )}
                            <span
                                className="text-xs font-bold bg-purple-100 text-purple-700 border border-purple-200 px-2 py-1 rounded">RETIRADA</span>
                            <span
                                className="text-xs font-bold bg-gray-100 text-gray-600 border border-gray-200 px-2 py-1 rounded"
                                title="Prazo SLA">{getSlaInfo(req).label}</span>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                            <LiveTimer startTime={req.timestamp} variant="pending" slaLimitSeconds={getSlaInfo(req).secs} />
                            <span className="text-xs text-gray-500 flex items-center mt-1">
                                <Clock size={12} className="mr-1" />
                                {new Date(req.timestamp).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às {new Date(req.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-sm text-gray-600 mb-3">
                        <div className="col-span-2">
                            <span className="font-semibold">Setor:</span> {req.sector || req.unit || '-'}
                            <span className="ml-2 font-bold text-blue-700">(R: {req.requester_ramal || req.extension || '-'})</span>
                        </div>
                        <div>
                            <span className="font-semibold">Solicitante:</span> {req.requester_name || req.requesterName || '-'}
                        </div>
                        <div>
                            <span className="font-semibold">Matrícula:</span> {req.requester_badge || req.requesterBadge || '-'}
                        </div>
                        <div>
                            <span className="font-semibold">Paciente:</span> {req.patient_name || req.patientName || '-'}
                        </div>
                        <div>
                            <span className="font-semibold">Leito:</span> {req.patient_bed || req.patientBed || '-'}
                        </div>
                        <div className="col-span-2">
                            <span className="font-semibold">MV:</span> <span className="font-mono bg-gray-100 px-1 py-0.5 rounded text-xs">{req.patient_mv || '000000'}</span>
                        </div>
                        <div className="col-span-2 mt-1 bg-gray-50 p-2 rounded border border-gray-100">
                            <p><span className="font-semibold">TAG a Recolher:</span> <span
                                className="font-mono font-bold bg-white px-1 border rounded">{req.equipmentTag}</span></p>
                        </div>
                    </div>
                    {(req.problem_reported === true || req.problem_reported === 'true') && (
                        <div className="mt-2 mb-3 bg-red-50 border border-red-200 text-red-700 p-2 rounded text-sm flex flex-col">
                            <span className="font-bold flex items-center gap-1">
                                ⚠️ Atenção: Equipamento com Defeito
                            </span>
                            <span className="italic mt-1 text-xs">{req.problem_description || 'Nenhuma descrição fornecida.'}</span>
                        </div>
                    )}
                    <div className="mt-3 pt-3 border-t border-gray-100 flex justify-end gap-3">
                        <button data-testid="cancel-request-button" onClick={() => setIsCancelling(true)} className="h-[40px] px-4 rounded-lg text-red-600 font-bold hover:bg-red-50 flex items-center text-sm transition-colors border border-transparent hover:border-red-200">Cancelar</button>
                        <button data-testid="confirm-request-button" onClick={() => onProcessPickup(req)} className="h-[40px] px-4 rounded-lg bg-purple-600 text-white font-bold hover:bg-purple-700 flex items-center text-sm">
                            <ClipboardList size={16} className="mr-2" /> Receber / Triagem
                        </button>
                    </div>
                </div>
                {renderCancelModal()}
            </>
        );
    }

    return (
        <>
            <div className={`p-4 transition-colors ${baseStyle}`} data-testid="pending-request-card">
                <div className="flex justify-between items-start mb-2">
                    <div className="flex items-center flex-wrap gap-2">
                        <UrgencyBadge isUrgent={req.isUrgent} />
                        {req.tevPriority === 1 && !req.isUrgent && <span
                            className="text-xs font-bold text-red-600 bg-red-50 px-2 py-1 rounded border border-red-200">NÍVEL
                            1 (ALTO RISCO)</span>}
                        {req.tevPriority === 2 && !req.isUrgent && <span
                            className="text-xs font-bold text-orange-600 bg-orange-50 px-2 py-1 rounded border border-orange-200">NÍVEL
                            2 (MÉDIO RISCO)</span>}
                        <span className="text-sm font-bold text-gray-800">{req.equipmentType}</span>
                        {req.equipmentTag && (
                            <span className="font-mono font-bold bg-white px-2 py-0.5 text-xs text-gray-700 border border-gray-300 rounded shadow-sm">
                                {req.equipmentTag}
                            </span>
                        )}
                        <span
                            className="text-xs font-bold bg-gray-100 text-gray-600 border border-gray-200 px-2 py-1 rounded"
                            title="Prazo SLA">{getSlaInfo(req).label}</span>
                        {req.isWaitlisted && <span
                            className="text-xs font-bold bg-orange-200 text-orange-800 border border-orange-300 px-2 py-1 rounded">FILA
                            DE ESPERA</span>}
                    </div>
                    <div className="flex flex-col items-end gap-1">
                        <LiveTimer startTime={req.timestamp} variant={timerVariantOp}
                            slaLimitSeconds={getSlaInfo(req).secs} />
                        <span className="text-xs text-gray-500 flex items-center mt-1">
                            <Clock size={12} className="mr-1" />
                            {new Date(req.timestamp).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às {new Date(req.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm text-gray-600 mb-3 mt-2">
                    <div className="col-span-2">
                        <span className="font-semibold">Setor:</span> {req.sector || req.unit || '-'}
                        <span className="ml-2 font-bold text-blue-700">(R: {req.requester_ramal || req.extension || '-'})</span>
                    </div>
                    <div>
                        <span className="font-semibold">Solicitante:</span> {req.requester_name || req.requesterName || '-'}
                    </div>
                    <div>
                        <span className="font-semibold">Matrícula:</span> {req.requester_badge || req.requesterBadge || '-'}
                    </div>
                    <div>
                        <span className="font-semibold">Paciente:</span> {req.patient_name || req.patientName || '-'}
                    </div>
                    <div>
                        <span className="font-semibold">Leito:</span> {req.patient_bed || req.patientBed || '-'}
                    </div>
                    <div className="col-span-2">
                        <span className="font-semibold">MV:</span> <span className="font-mono bg-gray-100 px-1 py-0.5 rounded text-xs">{req.patient_mv || '000000'}</span>
                    </div>
                    {req.accessories && req.accessories.length > 0 && <div className="col-span-2"><span className="font-semibold">Detalhes:</span> {req.accessories.join(', ')}</div>}
                </div>

                {(req.kind === 'recolhimento' || req.kind === 'return_pickup') && (req.problem_reported === true || req.problem_reported === 'true') && (
                    <div className="mt-2 mb-3 bg-red-50 border border-red-200 text-red-700 p-2 rounded text-sm flex flex-col">
                        <span className="font-bold flex items-center gap-1">
                            ⚠️ Atenção: Equipamento com Defeito
                        </span>
                        <span className="italic mt-1 text-xs">{req.problem_description || 'Nenhuma descrição fornecida.'}</span>
                    </div>
                )}
                <div className="mt-3 pt-3 border-t border-gray-100">

                    {req.notificationMessage && (
                        <div className={`mb-3 border p-3 rounded-lg text-sm flex items-start gap-2 animate-fade-in shadow-sm ${req.notificationType === 'unavailable'
                            ? 'bg-red-50 border-red-200 text-red-800'
                            : 'bg-blue-50 border-blue-200 text-blue-800'}`}>
                            {req.notificationType === 'unavailable' ? <AlertTriangle size={16} /> : <Send size={16} />}
                            <div>
                                <span className="font-bold block text-xs uppercase mb-0.5 opacity-80">Mensagem da CEIC</span>
                                {req.notificationMessage}
                            </div>
                        </div>
                    )}
                    {req.kind !== 'recolhimento' && req.status !== 'in_transfer' && (
                        <div className="flex justify-between items-center mb-2">
                            <p className="text-xs font-bold text-gray-500 uppercase">Ações Operacionais</p>
                            <div className="flex items-center gap-4">
                                <button onClick={() => setIsNotifying(true)} className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 transition-colors">
                                    <Send size={14} /> Notificar
                                </button>
                                <button data-testid="cancel-request-button" onClick={() => setIsCancelling(true)} className="text-xs font-bold text-red-500 hover:text-red-700 underline underline-offset-2 transition-colors">Cancelar</button>
                            </div>
                        </div>
                    )}
                    <div className="flex flex-col gap-2">
                        <div className="flex-1">
                            {req.status === 'in_transfer' ? (
                                <div className="bg-green-50 border border-green-200 text-green-900 p-4 rounded-xl text-sm shadow-sm flex items-center gap-3">
                                    <Send size={18} className="animate-pulse text-green-600" />
                                    <div>
                                        <p className="font-bold">Equipamento Alocado</p>
                                        <p className="text-xs opacity-80">Aguardando confirmação de recebimento na unidade destino.</p>
                                    </div>
                                </div>
                            ) : req.status === 'pickup_requested' ? (
                                <div className="space-y-2">
                                    {req.claimedBy && (
                                        <div className="flex items-center gap-2 bg-purple-50 text-purple-800 p-2 rounded-lg text-sm font-bold border border-purple-200">
                                            <Truck size={16} className="animate-pulse" /> Em rota de retirada por: {req.claimedBy}
                                        </div>
                                    )}
                                    {!req.claimedBy && (
                                        <button onClick={() => {
                                            const name = window.prompt("Qual o seu nome?");
                                            if (name && name.trim()) onClaimPickup(req.id, name.trim());
                                        }} className="w-full h-[40px] px-4 rounded-xl bg-indigo-100 text-indigo-700 font-bold hover:bg-indigo-200 flex items-center justify-center shadow-sm">
                                            <Truck size={18} className="mr-2" /> Estou indo retirar
                                        </button>
                                    )}
                                    <button onClick={() => onProcessPickup(req)} className="w-full h-[44px] px-4 rounded-xl bg-purple-600 text-white font-bold hover:bg-purple-700 flex items-center justify-center shadow-sm">
                                        <ClipboardList size={18} className="mr-2" /> Devolução/Triagem
                                    </button>
                                </div>
                            ) : String(req.equipmentType || '').trim().toUpperCase() === 'APENAS ACESSÓRIOS' || String(req.equipmentType || '').trim().toUpperCase() === 'APENAS ACESSORIOS' ? (
                                <button onClick={() => onFulfill(req, 'ACESSORIOS')} className="w-full h-[44px] px-4 rounded-xl bg-green-600 text-white font-bold hover:bg-green-700 flex items-center justify-center shadow-sm">
                                    <BadgeCheck size={18} className="mr-2" /> Concluir Entrega de Acessórios
                                </button>
                            ) : isMultiTag ? (
                                <div className="flex flex-col gap-3">
                                    {multiTagItemsList.map((item, idx) => {
                                        const isOpt = optionalMultiTagItems.has(item);
                                        return (
                                            <div key={idx} className="flex flex-col sm:flex-row sm:items-center gap-2">
                                                <span className="text-xs font-bold text-gray-700 min-w-[180px] truncate flex items-center gap-1.5"
                                                    title={item}>
                                                    <span>{item}:</span>
                                                    {isOpt && <span className="text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded">Opcional</span>}
                                                </span>
                                                <div className="relative flex-1 flex items-center gap-1.5" data-testid="equipment-tag-input">
                                                    <div className="relative flex-1">
                                                        <Tag className="absolute left-3 top-[14px] text-gray-400 z-20 pointer-events-none" size={16} />
                                                        <SearchDropdown
                                                            value={multiTags[item] || ''}
                                                            onChange={(val) => setMultiTags({
                                                                ...multiTags,
                                                                [item]: val.toUpperCase()
                                                            })}
                                                            options={(availableTags[normUpper(item)] || []).filter(Boolean).map(t => ({ value: t, label: t }))}
                                                            placeholder={isOpt ? `Opcional — selecionar TAG p/ ${item}...` : `Buscar e selecionar TAG p/ ${item}...`}
                                                            className="w-full text-sm font-mono pl-[38px] py-[10px]"
                                                        />
                                                    </div>
                                                    {isOpt && multiTags[item] && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setMultiTags(prev => ({ ...prev, [item]: '' }))}
                                                            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors shrink-0"
                                                            title={`Remover ${item} opcional`}
                                                        >
                                                            <X size={16} />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                    <button data-testid="confirm-submit-button" onClick={handleConfirm}
                                        className="h-[44px] px-4 rounded-xl bg-green-600 text-white font-bold hover:bg-green-700 flex items-center justify-center whitespace-nowrap mt-1 shadow-sm">
                                        <BadgeCheck size={18} className="mr-2" /> {isMonitorTransporte && !(multiTags['MÓDULO MULTIPARAMÉTRICO'] || '').trim() ? 'Confirmar Entrega' : 'Confirmar Todos'}
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <div className="flex flex-col sm:flex-row items-stretch gap-2">
                                        <div className="relative flex-1" data-testid="equipment-tag-input">
                                            <Tag className="absolute left-3 top-[14px] text-gray-400 z-20 pointer-events-none" size={16} />
                                            <SearchDropdown
                                                value={typedTag}
                                                onChange={(val) => setTypedTag(val.toUpperCase())}
                                                options={(Array.isArray(availableTags) ? availableTags : []).filter(Boolean).map(t => ({ value: t, label: t }))}
                                                placeholder="Buscar e selecionar TAG..."
                                                className="pl-[38px] font-mono w-full min-h-[44px]"
                                            />
                                        </div>
                                        <button data-testid="confirm-submit-button" onClick={handleConfirm}
                                            className="h-[44px] px-4 rounded-xl bg-green-600 text-white font-bold hover:bg-green-700 flex items-center justify-center whitespace-nowrap">
                                            <BadgeCheck size={18} className="mr-2" /> Confirmar
                                        </button>
                                    </div>
                                    <p className="text-xs text-gray-400 mt-1">Disp. estoque: <span className="font-bold">{
                                        inventory ? inventory.filter(i => {
                                            const eqType = String(req.equipmentType || '').trim().toUpperCase();
                                            const itemType = String(i.type || '').trim().toUpperCase();
                                            return itemType === eqType && i.status === 'available';
                                        }).length : 0
                                    }</span></p>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </div>
            {renderCancelModal()}
            {renderNotifyModal()}
        </>
    );
};

export default PendingRequestCard;
