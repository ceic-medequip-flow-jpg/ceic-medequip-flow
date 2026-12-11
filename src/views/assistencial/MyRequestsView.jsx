import { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Package, AlertTriangle, User, Clock, Siren, CheckCircle, List, X, Send, XCircle } from 'lucide-react';
import { normUpper, sameText, splitTagList, getSlaInfo } from '../../utils/helpers';
import { LiveTimer } from '../../components/SharedUI';

export const MyRequestsView = ({ requests, sector, onBack, onCancel, onWaitlist, showNotification, inventory, userProfile, onConfirmTransfer }) => {
    const isSupervisor09B2 = String(userProfile?.login || '').trim().toUpperCase() === '09B2';

    const groupedRequests = useMemo(() => {
        if (!isSupervisor09B2) return { 'Meus Pedidos': requests };
        return requests.reduce((acc, req) => {
            const key = (req.transfer_to || req.sector || 'Desconhecido').split(' - ')[0];
            if (!acc[key]) acc[key] = [];
            acc[key].push(req);
            return acc;
        }, {});
    }, [requests, isSupervisor09B2]);

    const [cancelModalData, setCancelModalData] = useState(null);

    const openCancelModal = (req, isAutoReason = false) => {
        setCancelModalData({
            reqId: req.id,
            type: req.equipmentType,
            reason: isAutoReason ? 'Cancelado por indisponibilidade do equipamento' : '',
            name: '',
            badge: '',
            isAutoReason
        });
    };

    const confirmCancel = () => {
        if (!cancelModalData.reason || !cancelModalData.name || !cancelModalData.badge) {
            showNotification('error', 'Preencha todos os campos para cancelar a solicitação.');
            return;
        }
        onCancel(cancelModalData.reqId, {
            cancelReason: cancelModalData.reason, cancelName: cancelModalData.name,
            cancelBadge: cancelModalData.badge
        });
        setCancelModalData(null);
    };

    const [receiptModalData, setReceiptModalData] = useState(null);

    const openReceiptModal = (req) => {
        setReceiptModalData({
            req,
            name: '',
            badge: ''
        });
    };

    const confirmReceipt = () => {
        if (!receiptModalData.name.trim() || !receiptModalData.badge.trim()) {
            showNotification('error', 'Preencha nome e matrícula para receber o equipamento.');
            return;
        }
        onConfirmTransfer(receiptModalData.req, null, { name: receiptModalData.name, badge: receiptModalData.badge });
        setReceiptModalData(null);
    };

    const renderCancelModal = () => {
        if (!cancelModalData) return null;
        return createPortal(
            <div className="modal-overlay z-50">
                <div
                    className="bg-white p-6 rounded-2xl shadow-2xl max-w-sm w-full animate-fade-in border border-red-100 max-h-[85vh] overflow-y-auto">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-bold text-red-600 flex items-center gap-2">
                            <AlertTriangle size={20} /> Cancelar Solicitação
                        </h3>
                        <button onClick={() => setCancelModalData(null)} className="text-gray-400 hover:text-gray-600">
                            <X size={20} />
                        </button>
                    </div>
                    <div className="bg-red-50 p-3 rounded-lg mb-5 text-sm text-red-800 border border-red-100">
                        <p><span className="font-bold">ID:</span> {cancelModalData.reqId}</p>
                        <p><span className="font-bold">Item:</span> {cancelModalData.type}</p>
                    </div>
                    <div className="space-y-4 mb-6">
                        <div>
                            <label className="label text-gray-700">Motivo do cancelamento *</label>
                            <textarea className={`input border-gray-300 ${cancelModalData.isAutoReason
                                ? 'bg-gray-100 text-gray-500 font-bold' : 'focus:border-red-500 focus:ring-red-500'}`} rows="2"
                                value={cancelModalData.reason} onChange={e => !cancelModalData.isAutoReason && setCancelModalData({ ...cancelModalData, reason: e.target.value })}
                                required
                                readOnly={cancelModalData.isAutoReason}
                                placeholder="Ex: Encontrado na unidade, desistência, etc.">
                            </textarea>
                        </div>
                        <div><label className="label text-gray-700">Seu Nome *</label><input type="text"
                            className="input border-gray-300 focus:border-red-500" value={cancelModalData.name}
                            onChange={e => setCancelModalData({ ...cancelModalData, name: e.target.value })} placeholder="Nome do profissional" required /></div>
                        <div><label className="label text-gray-700">Sua Matrícula *</label><input type="text"
                            className="input border-gray-300 focus:border-red-500" value={cancelModalData.badge}
                            onChange={e => setCancelModalData({ ...cancelModalData, badge: e.target.value })} placeholder="Ex: 12345" required /></div>
                    </div>
                    <div className="flex gap-3">
                        <button onClick={() => setCancelModalData(null)} className="flex-1 py-2.5 text-gray-600 font-bold bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors">Voltar</button>
                        <button onClick={confirmCancel}
                            className="flex-1 py-2.5 bg-red-600 text-white font-bold rounded-xl hover:bg-red-700 transition-colors shadow-lg shadow-red-200">Confirmar</button>
                    </div>
                </div>
            </div>,
            document.body
        );
    };

    const renderReceiptModal = () => {
        if (!receiptModalData) return null;
        return createPortal(
            <div className="modal-overlay z-50">
                <div className="bg-white p-6 rounded-2xl shadow-2xl max-w-sm w-full animate-fade-in border border-green-100 max-h-[85vh] overflow-y-auto">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-bold text-green-600 flex items-center gap-2">
                            <CheckCircle size={20} /> Confirmar Recebimento
                        </h3>
                        <button onClick={() => setReceiptModalData(null)} className="text-gray-400 hover:text-gray-600">
                            <X size={20} />
                        </button>
                    </div>
                    <div className="bg-green-50 p-3 rounded-lg mb-5 text-sm text-green-800 border border-green-200 space-y-1">
                        <p><span className="font-bold">Item:</span> {receiptModalData.req.equipmentType}</p>
                        <p className="font-mono text-lg font-bold">TAG(s): {receiptModalData.req.equipmentTag}</p>
                        {(receiptModalData.req.patientName && receiptModalData.req.patientName !== 'Não Informado') && (
                            <p className="text-xs text-green-900 pt-1 border-t border-green-200/70">
                                <span className="font-bold">Paciente:</span> {receiptModalData.req.patientName}
                                {receiptModalData.req.patient_mv && receiptModalData.req.patient_mv !== '000000'
                                    ? ` | MV: ${receiptModalData.req.patient_mv}`
                                    : ''}
                                {receiptModalData.req.patientBed
                                    ? ` | Leito/Sala: ${receiptModalData.req.patientBed}`
                                    : ''}
                            </p>
                        )}
                        <p className="text-green-700 pt-1 text-xs">
                            {receiptModalData.req.kind === 'remanejamento'
                                ? 'Este equipamento foi remanejado para a sua unidade. Confira os dados do paciente e confirme o recebimento abaixo.'
                                : 'A CEIC informou a entrega deste equipamento na sua unidade. Confirme o recebimento abaixo.'}
                        </p>
                    </div>
                    <div className="space-y-4 mb-6">
                        <div>
                            <label className="label text-gray-700">Seu Nome *</label>
                            <input className="input border-gray-300 focus:border-green-500 focus:ring-green-500"
                                value={receiptModalData.name} onChange={e => setReceiptModalData({ ...receiptModalData, name: e.target.value })}
                                required placeholder="Responsável pelo recebimento" />
                        </div>
                        <div>
                            <label className="label text-gray-700">Sua Matrícula *</label>
                            <input className="input border-gray-300 focus:border-green-500 focus:ring-green-500"
                                value={receiptModalData.badge} onChange={e => setReceiptModalData({ ...receiptModalData, badge: e.target.value })}
                                required placeholder="Ex: 12345" />
                        </div>
                    </div>
                    <div className="flex gap-3">
                        <button onClick={() => setReceiptModalData(null)} className="flex-1 py-2.5 text-gray-600 font-bold bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors">Voltar</button>
                        <button onClick={confirmReceipt} className="flex-1 py-2.5 bg-green-600 text-white font-bold rounded-xl hover:bg-green-700 transition-colors shadow-lg shadow-green-200">Confirmar</button>
                    </div>
                </div>
            </div>,
            document.body
        );
    };

    return (
        <div className="animate-fade-in w-full max-w-screen-xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                    <List className="text-blue-600" /> Meus Pedidos ({sector})
                </h2>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                {requests.length === 0 ? (
                    <div className="p-12 text-center text-gray-400 flex flex-col items-center">
                        <Package size={48} className="mb-3 opacity-20" />
                        <p>Nenhum pedido pendente.</p>
                    </div>
                ) : (
                    <div>
                        {Object.keys(groupedRequests).sort().map(groupName => (
                            <div key={groupName} className="mb-6 last:mb-0">
                                {isSupervisor09B2 && (
                                    <div className="bg-gray-100 px-4 py-2 font-bold text-gray-700 uppercase border-b border-gray-200">
                                        Unidade: {groupName}
                                    </div>
                                )}
                                <div className="divide-y divide-gray-100 bg-white">
                                    {groupedRequests[groupName].map((req, index) => {
                                        let timerVariantAst = 'pending';
                                        let timerStartAst = req.timestamp;

                                        if (req.isWaitlisted) {
                                            timerVariantAst = 'waitlist_ast';
                                            timerStartAst = req.waitlistTime;
                                        } else if (req.notificationType === 'unavailable') {
                                            timerVariantAst = 'unavailable_ast';
                                            timerStartAst = req.notificationTime;
                                        }

                                        return (
                                            <div key={`${req.id}-${index}`} data-testid="request-card" className={`p-4 transition-colors ${req.isWaitlisted ? 'bg-orange-50/30'
                                                : 'hover:bg-gray-50'}`}>
                                                <div className="flex justify-between items-start">
                                                    <div className="flex items-start gap-3 flex-1">
                                                        <div className={`p-2 rounded-lg ${req.isEmergency ? 'bg-red-100 text-red-600'
                                                            : 'bg-blue-100 text-blue-600'}`}>{req.isEmergency ?
                                                                <Siren size={20} /> :
                                                                <Package size={20} />}
                                                        </div>
                                                        <div className="flex-1">
                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                <h3 data-testid="request-equipment-name" className="font-bold text-gray-800">{req.equipmentType}</h3>
                                                                {req.kind === 'remanejamento' && (
                                                                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-purple-100 text-purple-800 border border-purple-200">
                                                                        Remanejamento
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <p className="text-sm text-gray-600 mt-1">{req.accessories && req.accessories.length > 0
                                                                ? req.accessories.join(', ') : 'Sem detalhes adicionais'}</p>
                                                            <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
                                                                <span className="flex items-center gap-1">
                                                                    <User size={12} /> <span data-testid="request-patient-name">{req.patientName}</span>
                                                                    {(req.patient_mv || req.patientBed) && (
                                                                        <span data-testid="request-patient-mv" className="ml-2 font-mono bg-gray-100 px-1.5 py-0.5 rounded text-[10px]">
                                                                            {req.patient_mv ? `MV: ${req.patient_mv}` : 'MV: N/D'}
                                                                            {req.patientBed ? ` | Leito/Sala: ${req.patientBed}` : ''}
                                                                        </span>
                                                                    )}
                                                                </span>
                                                                <span className="flex items-center gap-1">
                                                                    <Clock size={12} /> {new Date(req.timestamp).toLocaleTimeString()}
                                                                </span>
                                                            </div>

                                                            {req.isWaitlisted && (
                                                                <div
                                                                    className="mt-3 bg-orange-100 border border-orange-200 text-orange-800 p-3 rounded-lg text-sm flex flex-col md:flex-row md:items-center justify-between gap-3 animate-fade-in shadow-sm font-bold">
                                                                    <div className="flex items-center gap-2">
                                                                        <AlertTriangle size={18} /> EQUIPAMENTO EM FILA DE ESPERA...
                                                                    </div>
                                                                    <button onClick={() => {
                                                                        setCancelModalData({
                                                                            reqId: req.id,
                                                                            type: req.equipmentType,
                                                                            reason: '',
                                                                            name: '',
                                                                            badge: '',
                                                                            isAutoReason: false
                                                                        });
                                                                    }} className="px-3 py-1.5 bg-white text-red-600 border border-red-200 font-bold rounded-lg shadow-sm text-xs hover:bg-red-700 transition-colors">Cancelar Solicitação</button>
                                                                </div>
                                                            )}

                                                            {req.status === 'in_transfer' && (
                                                                (() => {
                                                                    const reqTags = splitTagList(req.equipmentTag);
                                                                    const equip = inventory?.find(i => reqTags.includes(normUpper(i.tag)));
                                                                    const matchesMyUnit = sameText(req.sector, userProfile?.login) || sameText(req.sector, userProfile?.sector) || sameText(req.requesterBadge, userProfile?.login) || (req.sector && userProfile?.login && normUpper(req.sector).startsWith(normUpper(userProfile.login) + ' - '));
                                                                    const isReceiver = sameText(req.transfer_to, userProfile?.login) || sameText(req.transfer_to, userProfile?.sector) || sameText(equip?.transferTo, userProfile?.login) || sameText(equip?.transferTo, userProfile?.sector) || ((!equip?.transferTo || req.kind === 'remanejamento') && matchesMyUnit);
                                                                    if (isReceiver) {
                                                                        return (
                                                                            <div className="mt-3 bg-green-50 border border-green-200 text-green-800 p-3 rounded-lg text-sm flex flex-col md:flex-row md:items-center justify-between gap-3 animate-fade-in shadow-sm font-bold">
                                                                                <div className="flex items-center gap-2 flex-wrap">
                                                                                    <Package size={18} className="animate-pulse shrink-0" />
                                                                                    <span>AGUARDANDO CONFIRMAÇÃO... <span className="ml-1 font-mono bg-white px-2 py-0.5 rounded text-green-900 border border-green-300 shadow-sm">TAG(s): {req.equipmentTag}</span></span>
                                                                                </div>
                                                                                {!isSupervisor09B2 && (
                                                                                    <button onClick={() => openReceiptModal(req)} className="px-3 py-1.5 bg-green-600 text-white font-bold rounded-lg shadow-sm text-xs hover:bg-green-700 transition-colors flex items-center gap-2">
                                                                                        <CheckCircle size={16} /> Confirmar Recebimento
                                                                                    </button>
                                                                                )}
                                                                            </div>
                                                                        );
                                                                    } else {
                                                                        return (
                                                                            <div className="mt-3 bg-orange-50 border border-orange-200 text-orange-800 p-3 rounded-lg text-sm flex flex-col md:flex-row md:items-center justify-between gap-3 animate-fade-in shadow-sm font-bold opacity-75">
                                                                                <div className="flex items-center gap-2">
                                                                                    <Send size={18} className="animate-pulse" /> Equipamento em Transferência (Bloqueado)
                                                                                </div>
                                                                                <span className="text-xs bg-orange-100 text-orange-700 px-2.5 py-1 rounded-md border border-orange-200">
                                                                                    Aguardando Aceite da Unidade Destino
                                                                                </span>
                                                                            </div>
                                                                        );
                                                                    }
                                                                })()
                                                            )}

                                                            {req.status === 'pickup_requested' && (
                                                                <div className="mt-3 p-3 bg-blue-50 text-blue-800 text-sm rounded border border-blue-200">
                                                                    <strong>Instrução de Devolução:</strong> {req.catalogo_equipamentos?.instrucao_devolucao || "O equipamento deverá ser entregue na CEIC o mais breve possível, em até 2h."}
                                                                </div>
                                                            )}

                                                            {req.notificationMessage && !req.isWaitlisted && req.status !== 'approved' && req.status !== 'in_transfer' && (
                                                                <div className={`mt-3 border p-3 rounded-lg text-sm flex flex-col gap-2 animate-fade-in
                                    shadow-sm ${req.notificationType === 'unavailable'
                                                                        ? 'bg-red-50 border-red-200 text-red-800'
                                                                        : 'bg-blue-50 border-blue-200 text-blue-800'}`}>
                                                                    <div className="flex items-start gap-2">
                                                                        <div className="mt-0.5">{req.notificationType === 'unavailable' ?
                                                                            <AlertTriangle size={16} /> :
                                                                            <Send size={16} />}
                                                                        </div>
                                                                        <div>
                                                                            <span
                                                                                className="font-bold block text-xs uppercase mb-0.5 opacity-80">Mensagem
                                                                                da CEIC</span>
                                                                            {req.notificationMessage}
                                                                        </div>
                                                                    </div>
                                                                    {req.notificationType === 'unavailable' && (
                                                                        <div className="flex flex-wrap gap-2 mt-2 pt-2 border-t border-red-200/50">
                                                                            <button data-testid="waitlist-button" onClick={() => onWaitlist(req.id)} className="px-3 py-1.5 bg-orange-600 text-white font-bold rounded-lg shadow-sm text-xs hover:bg-orange-700 transition-colors">Aguardar em Fila de Espera</button>
                                                                            <button onClick={() => openCancelModal(req, true)} className="px-3 py-1.5 bg-red-600 text-white font-bold rounded-lg shadow-sm text-xs hover:bg-red-700 transition-colors">Cancelar Solicitação</button>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            )}


                                                        </div>
                                                    </div>
                                                    <div className="flex flex-col items-end gap-2 ml-4 shrink-0">
                                                        <div className="flex items-center gap-2">
                                                            {!isSupervisor09B2 && req.status !== 'approved' && req.status !== 'in_transfer' && (
                                                                <button onClick={() => openCancelModal(req, false)} className="text-red-500 hover:text-red-700 bg-red-50 hover:bg-red-100 px-2 py-1 rounded text-xs font-bold transition-colors border border-red-100 flex items-center gap-1" title="Cancelar Pedido">
                                                                    <XCircle size={14} /> Cancelar
                                                                </button>
                                                            )}
                                                            {req.status === 'in_transfer' ? (
                                                                (() => {
                                                                    const reqTags = splitTagList(req.equipmentTag);
                                                                    const equip = inventory?.find(i => reqTags.includes(normUpper(i.tag)));
                                                                    const matchesMyUnit = sameText(req.sector, userProfile?.login) || sameText(req.sector, userProfile?.sector) || sameText(req.requesterBadge, userProfile?.login) || (req.sector && userProfile?.login && normUpper(req.sector).startsWith(normUpper(userProfile.login) + ' - '));
                                                                    const isReceiver = sameText(req.transfer_to, userProfile?.login) || sameText(req.transfer_to, userProfile?.sector) || sameText(equip?.transferTo, userProfile?.login) || sameText(equip?.transferTo, userProfile?.sector) || ((!equip?.transferTo || req.kind === 'remanejamento') && matchesMyUnit);
                                                                    if (isReceiver) {
                                                                        return (
                                                                            <span className="text-xs font-bold px-2 py-1 rounded bg-purple-100 text-purple-800 border border-purple-200">
                                                                                RECEBIMENTO PENDENTE
                                                                            </span>
                                                                        );
                                                                    } else {
                                                                        return (
                                                                            <span className="text-xs font-bold px-2 py-1 rounded bg-orange-100 text-orange-800 border border-orange-200 animate-pulse">
                                                                                EQUIPAMENTO EM TRANSFERÊNCIA
                                                                            </span>
                                                                        );
                                                                    }
                                                                })()
                                                            ) : (
                                                                <span data-testid="request-status" className={`text-xs font-bold px-2 py-1 rounded ${req.isWaitlisted
                                                                    ? 'bg-orange-100 text-orange-800' : (req.status === 'approved'
                                                                        ? 'bg-blue-100 text-blue-800' : 'bg-yellow-100 text-yellow-800')}`}>
                                                                    {req.isWaitlisted ? 'FILA DE ESPERA' : (req.status === 'approved' ? 'EM CURSO' :
                                                                        'PENDENTE')}
                                                                </span>
                                                            )}
                                                        </div>
                                                        {(req.status === 'pending' || req.isWaitlisted || req.status === 'waitlisted') &&
                                                            <LiveTimer startTime={timerStartAst} variant={timerVariantAst}
                                                                slaLimitSeconds={getSlaInfo(req).secs} />}
                                                        <p className="text-xs text-gray-400 mt-1">{new Date(req.timestamp).toLocaleDateString()}</p>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
            {renderCancelModal()}
            {renderReceiptModal()}
        </div>
    );
};

export default MyRequestsView;
