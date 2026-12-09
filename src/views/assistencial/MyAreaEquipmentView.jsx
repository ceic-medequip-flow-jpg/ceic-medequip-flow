import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Package, Tag, User, LogOut, CheckCircle, MapPin, X, Send, XCircle } from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { normUpper, splitTagList, sameText } from '../../utils/helpers';

export const MyAreaEquipmentView = ({ inventory, sector, requests, onRequestPickup, onTransferEquipment,
    onConfirmTransfer, onConfirmReceipt, showNotification, onBack, userProfile }) => {
    const [modalOpen, setModalOpen] = useState(false);
    const [selectedItem, setSelectedItem] = useState(null);

    const [collaboratorName, setCollaboratorName] = useState('');
    const [collaboratorBadge, setCollaboratorBadge] = useState('');

    const [hasIssue, setHasIssue] = useState('');
    const [issueDescription, setIssueDescription] = useState('');

    const [transferModalOpen, setTransferModalOpen] = useState(false);
    const [destinationSector, setDestinationSector] = useState('');
    const [destinationBed, setDestinationBed] = useState('');
    const [transferPatientName, setTransferPatientName] = useState('');
    const [transferPatientMV, setTransferPatientMV] = useState('');

    const [receiveModalOpen, setReceiveModalOpen] = useState(false);
    const [receiveAction, setReceiveAction] = useState('accept');

    const [receiptModalOpen, setReceiptModalOpen] = useState(false);
    const [receiptActionType, setReceiptActionType] = useState('receipt'); // 'receipt' or 'transfer'
    const [confirmingReceiptTag, setConfirmingReceiptTag] = useState(null);

    const [unidades, setUnidades] = useState([]);

    useEffect(() => {
        const fetchUnidades = async () => {
            const { data, error } = await supabase
                .from('ceic_usuarios')
                .select('login, nome')
                .order('login', { ascending: true });
            if (!error && data) {
                setUnidades(data);
            }
        };
        fetchUnidades();
    }, []);

    const isSupervisor09B2 = String(userProfile?.login || '').trim().toUpperCase() === '09B2';
    const blocosCC = ['CC_BLOCO1', 'CC_BLOCO2', 'CC_BLOCO3', 'CC_BLOCO4'];

    const myEquipments = (inventory || []).filter(e => {
        if (!e.location) return false;

        const loc = String(e.location).trim().toUpperCase();
        const transTo = String(e.transferTo || '').trim().toUpperCase();
        const userLogin = String(userProfile?.login || '').trim().toUpperCase();
        const inTransit = e.transferStatus === 'in_transit';

        let isMine = false;
        if (isSupervisor09B2) {
            isMine = blocosCC.includes(loc) || (inTransit && blocosCC.includes(transTo));
        } else {
            isMine = (loc === userLogin || (inTransit && transTo === userLogin));
        }

        // Exibe equipamentos que estão na unidade e não foram recolhidos pela CEIC
        const activeStatuses = ['in_use', 'allocated', 'pickup_requested', 'disponivel'];

        return loc !== 'CEIC' && isMine && activeStatuses.includes(e.status);
    });

    const linkedTags = new Set();
    const groupedEquipmentsRaw = [];

    myEquipments.forEach(item => {
        const t = normUpper(item.type);
        if (t === 'VENTILADOR PULMONAR INVASIVO') {
            const cassetes = myEquipments.filter(e => normUpper(e.type).includes('CASSETE EXPIRAT') && !linkedTags.has(e.tag));
            const cTag = cassetes.find(c => {
                const relatedReq = requests.find(r => r.equipmentTag && r.equipmentTag.includes(normUpper(item.tag)) && r.equipmentTag.includes(normUpper(c.tag)));
                return relatedReq || (c.location === item.location && c.patient_mv === item.patient_mv && c.patient_mv);
            });
            if (cTag) {
                item.pairedCassete = cTag;
                linkedTags.add(cTag.tag);
            }
        }

        if (t === 'VENTILADOR PULMONAR INVASIVO' || t === 'ALTO FLUXO') {
            const umidificadores = myEquipments.filter(e => normUpper(e.type) === 'UMIDIFICADOR' && !linkedTags.has(e.tag));
            const uTag = umidificadores.find(u => {
                const relatedReq = requests.find(r => r.equipmentTag && r.equipmentTag.includes(normUpper(item.tag)) && r.equipmentTag.includes(normUpper(u.tag)));
                return relatedReq || (u.location === item.location && u.patient_mv === item.patient_mv && u.patient_mv);
            });
            if (uTag) {
                item.pairedUmidificador = uTag;
                linkedTags.add(uTag.tag);
            }
        }

        if (t === 'MONITOR DE TRANSPORTE') {
            const modulos = myEquipments.filter(e => normUpper(e.type) === 'MODULO MULTIPARAMETRICO' && !linkedTags.has(e.tag));
            const modTag = modulos.find(m => {
                const relatedReq = requests.find(r => r.equipmentTag && r.equipmentTag.includes(normUpper(item.tag)) && r.equipmentTag.includes(normUpper(m.tag)));
                return relatedReq || (m.location === item.location && m.patient_mv === item.patient_mv && m.patient_mv);
            });
            if (modTag) {
                item.pairedModuloMultiparametrico = modTag;
                linkedTags.add(modTag.tag);
            }
        }

        if (t === 'MODULO DE CAPNOGRAFIA' || t === 'MÓDULO DE CAPNOGRAFIA') {
            const cabos = myEquipments.filter(e => normUpper(e.type) === 'CABO DE CAPNOGRAFIA' && !linkedTags.has(e.tag));
            const caboTag = cabos.find(c => {
                const relatedReq = requests.find(r => r.equipmentTag && r.equipmentTag.includes(normUpper(item.tag)) && r.equipmentTag.includes(normUpper(c.tag)));
                return relatedReq || (c.location === item.location && c.patient_mv === item.patient_mv && c.patient_mv);
            });
            if (caboTag) {
                item.pairedCapnoCabo = caboTag;
                linkedTags.add(caboTag.tag);
            }

            const celulas = myEquipments.filter(e => normUpper(e.type) === 'CELULA DE CAPNOGRAFIA' || normUpper(e.type) === 'CÉLULA DE CAPNOGRAFIA' && !linkedTags.has(e.tag));
            const celulaTag = celulas.find(c => {
                const relatedReq = requests.find(r => r.equipmentTag && r.equipmentTag.includes(normUpper(item.tag)) && r.equipmentTag.includes(normUpper(c.tag)));
                return relatedReq || (c.location === item.location && c.patient_mv === item.patient_mv && c.patient_mv);
            });
            if (celulaTag) {
                item.pairedCapnoCelula = celulaTag;
                linkedTags.add(celulaTag.tag);
            }
        }

        groupedEquipmentsRaw.push(item);
    });

    const mainEquipments = groupedEquipmentsRaw.filter(e => !linkedTags.has(e.tag));

    const groupedEquipments = mainEquipments.reduce((acc, item) => {
        let unitKey = 'Equipamentos do Setor';
        if (isSupervisor09B2) {
            const loc = String(item.location || '').trim().toUpperCase();
            const transTo = String(item.transferTo || '').trim().toUpperCase();
            if (item.transferStatus === 'in_transit' && blocosCC.includes(transTo)) {
                unitKey = transTo;
            } else {
                unitKey = loc || 'Desconhecido';
            }
        }

        let typeKey = item.type || item.model || 'Desconhecido';
        const tUpper = normUpper(typeKey);

        if (tUpper === 'CABO DE CAPNOGRAFIA' || tUpper === 'CELULA DE CAPNOGRAFIA' || tUpper === 'CÉLULA DE CAPNOGRAFIA') {
            typeKey = 'Capnografia - Acessórios Avulsos';
        } else if (tUpper === 'CASSETE EXPIRATÓRIO' || tUpper === 'CASSETE EXPIRATORIO' || tUpper === 'UMIDIFICADOR') {
            typeKey = 'Acessórios Avulsos (Ventilação/Alto Fluxo)';
        }

        if (!acc[unitKey]) acc[unitKey] = {};
        if (!acc[unitKey][typeKey]) acc[unitKey][typeKey] = [];
        acc[unitKey][typeKey].push(item);
        return acc;
    }, {});
    const hasAnyEquipment = Object.keys(groupedEquipments).length > 0;

    const handleReturnClick = (item) => {
        setSelectedItem(item); setCollaboratorName(''); setCollaboratorBadge(''); setHasIssue('');
        setIssueDescription(''); setModalOpen(true);
    };

    const confirmReturn = async () => {
        if (!collaboratorName || !collaboratorBadge) { showNotification('error', 'Preencha todos os campos obrigatórios.'); return; }
        if (hasIssue === 'Sim' && !issueDescription.trim()) { showNotification('error', 'Descreva o problema identificado.'); return; }

        // Separa as requisições para a devolução e aguarda para evitar race condition
        await onRequestPickup({
            equipmentTag: selectedItem.tag, collaboratorName, collaboratorBadge, hasIssue, issueDescription
        });
        if (selectedItem.pairedCassete) {
            await new Promise(r => setTimeout(r, 200));
            await onRequestPickup({
                equipmentTag: selectedItem.pairedCassete.tag, collaboratorName, collaboratorBadge, hasIssue, issueDescription
            });
        }
        if (selectedItem.pairedUmidificador) {
            await new Promise(r => setTimeout(r, 200));
            await onRequestPickup({
                equipmentTag: selectedItem.pairedUmidificador.tag, collaboratorName, collaboratorBadge, hasIssue, issueDescription
            });
        }
        if (selectedItem.pairedCapnoCabo) {
            await new Promise(r => setTimeout(r, 200));
            await onRequestPickup({
                equipmentTag: selectedItem.pairedCapnoCabo.tag, collaboratorName, collaboratorBadge, hasIssue, issueDescription
            });
        }
        if (selectedItem.pairedCapnoCelula) {
            await new Promise(r => setTimeout(r, 200));
            await onRequestPickup({
                equipmentTag: selectedItem.pairedCapnoCelula.tag, collaboratorName, collaboratorBadge, hasIssue, issueDescription
            });
        }
        if (selectedItem.pairedModuloMultiparametrico) {
            await new Promise(r => setTimeout(r, 200));
            await onRequestPickup({
                equipmentTag: selectedItem.pairedModuloMultiparametrico.tag, collaboratorName, collaboratorBadge, hasIssue, issueDescription
            });
        }

        setModalOpen(false);
    };
    const handleTransferClick = (item) => {
        setSelectedItem(item); setCollaboratorName(''); setCollaboratorBadge(''); setDestinationSector('');
        setDestinationBed(''); setTransferPatientName(''); setTransferPatientMV(''); setTransferModalOpen(true);
    };

    const confirmTransfer = () => {
        if (!destinationSector || !collaboratorName || !collaboratorBadge) { showNotification('error', 'Preencha todos os campos obrigatórios.'); return; }
        if (selectedItem?.patient_mv === '99999999' && (!transferPatientName || !transferPatientMV)) {
            showNotification('error', 'Preencha o Nome e o MV do novo paciente para efetivar este equipamento de Backup.');
            return;
        }
        let tagPayload = selectedItem.tag;
        if (selectedItem.pairedCassete) tagPayload += `, ${selectedItem.pairedCassete.tag}`;
        if (selectedItem.pairedUmidificador) tagPayload += `, ${selectedItem.pairedUmidificador.tag}`;
        if (selectedItem.pairedCapnoCabo) tagPayload += `, ${selectedItem.pairedCapnoCabo.tag}`;
        if (selectedItem.pairedCapnoCelula) tagPayload += `, ${selectedItem.pairedCapnoCelula.tag}`;
        if (selectedItem.pairedModuloMultiparametrico) tagPayload += `, ${selectedItem.pairedModuloMultiparametrico.tag}`;

        onTransferEquipment({
            equipmentTag: tagPayload, destination: destinationSector, destinationBed,
            collaboratorName, collaboratorBadge, transferPatientName, transferPatientMV
        });
        setTransferModalOpen(false);
    };

    const handleConfirmTransferClick = (item) => {
        setSelectedItem(item);
        setCollaboratorName('');
        setCollaboratorBadge('');
        setReceiptActionType('transfer');
        setReceiptModalOpen(true);
    };

    const handleReceiptClick = (item) => {
        setSelectedItem(item);
        setCollaboratorName('');
        setCollaboratorBadge('');
        setReceiptActionType('receipt');
        setReceiptModalOpen(true);
    };

    const confirmReceiptSubmit = async () => {
        if (!collaboratorName || !collaboratorBadge) {
            showNotification('error', 'Preencha nome e matrícula.');
            return;
        }
        setConfirmingReceiptTag(selectedItem.tag);

        let ok = false;
        if (receiptActionType === 'transfer') {
            const pedido = requests.find(r => normUpper(r.equipmentTag).includes(normUpper(selectedItem.tag)) && r.status === 'in_transfer');
            try {
                await onConfirmTransfer(selectedItem, pedido, { name: collaboratorName, badge: collaboratorBadge });
                if (selectedItem.pairedModuloMultiparametrico) {
                    await onConfirmTransfer(selectedItem.pairedModuloMultiparametrico, pedido, { name: collaboratorName, badge: collaboratorBadge });
                }
                ok = true;
            } catch (err) {
                ok = false;
            }
        } else {
            ok = await onConfirmReceipt({ equipmentTag: selectedItem.tag, collaboratorName, collaboratorBadge });
            if (ok && selectedItem.pairedModuloMultiparametrico) {
                await onConfirmReceipt({ equipmentTag: selectedItem.pairedModuloMultiparametrico.tag, collaboratorName, collaboratorBadge });
            }
        }

        setConfirmingReceiptTag(null);
        if (ok) setReceiptModalOpen(false);
    };

    return (
        <div className="animate-fade-in max-w-4xl mx-auto">
            {modalOpen && createPortal(
                <div className="modal-overlay">
                    <div
                        className="bg-white p-6 rounded-2xl shadow-2xl max-w-sm w-full animate-fade-in max-h-[85vh] overflow-y-auto">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-bold text-gray-800">Devolver Equipamento</h3>
                            <button onClick={() => setModalOpen(false)}>
                                <X className="text-gray-400" />
                            </button>
                        </div>
                        <div className="bg-blue-50 p-3 rounded-lg mb-4 text-sm text-blue-800">
                            <p className="font-bold">{selectedItem?.model}</p>
                            <p className="font-mono">{selectedItem?.tag}</p>
                        </div>
                        <div className="space-y-3 mb-4">
                            <div><label className="label">Seu Nome</label><input className="input"
                                value={collaboratorName} onChange={e => setCollaboratorName(e.target.value)}
                                placeholder="Nome completo" /></div>
                            <div><label className="label">Sua Matrícula</label><input className="input"
                                value={collaboratorBadge} onChange={e => setCollaboratorBadge(e.target.value)}
                                placeholder="00000" /></div>
                            <div>
                                <label className="label">Houve algum problema com o equipamento?</label>
                                <select className="input" value={hasIssue} onChange={e => setHasIssue(e.target.value)}>
                                    <option value="">Selecione...</option>
                                    <option value="Não">Não</option>
                                    <option value="Sim">Sim</option>
                                </select>
                            </div>
                            {hasIssue === 'Sim' && (
                                <div className="animate-fade-in bg-red-50 p-3 rounded-lg border border-red-100">
                                    <label className="label text-red-800">Qual o problema? *</label>
                                    <textarea className="input border-red-200" value={issueDescription}
                                        onChange={e => setIssueDescription(e.target.value)} required placeholder="Descreva a avaria ou defeito..." rows="2"></textarea>
                                </div>
                            )}
                        </div>
                        <button onClick={confirmReturn} className="btn-primary w-full">Confirmar Devolução</button>
                    </div>
                </div>,
                document.body
            )}

            {transferModalOpen && createPortal(
                <div className="modal-overlay">
                    <div
                        className="bg-white p-6 rounded-2xl shadow-2xl max-w-sm w-full animate-fade-in border border-purple-200 max-h-[85vh] overflow-y-auto">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-bold text-purple-700 flex items-center gap-2">
                                <Send size={20} /> Remanejar Equipamento
                            </h3>
                            <button onClick={() => setTransferModalOpen(false)}>
                                <X className="text-gray-400 hover:text-gray-700" />
                            </button>
                        </div>
                        <div className="bg-purple-50 p-3 rounded-lg mb-4 text-sm text-purple-800">
                            <p className="font-bold">{selectedItem?.model}</p>
                            <p className="font-mono">{selectedItem?.tag}</p>
                        </div>
                        <div className="space-y-4 mb-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="label text-gray-700">Setor/Unidade *</label>
                                    <select
                                        className="input border-purple-200 focus:border-purple-500 focus:ring-purple-500"
                                        value={destinationSector} onChange={e => setDestinationSector(e.target.value)}>
                                        <option value="">Selecione a unidade de destino</option>
                                        {unidades.map(u => (
                                            <option key={u.login} value={u.login}>
                                                {u.login} - {u.nome}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="label text-gray-700">{['CC_BLOCO1', 'CC_BLOCO2', 'CC_BLOCO3', 'CC_BLOCO4', '10B1'].includes(destinationSector) ? 'Sala' : ((unidades?.find(u => u.login === destinationSector)?.nome?.toUpperCase().includes('CIRURG') || destinationSector === '09B2') ? 'Sala Cirúrgica' : 'Leito Destino')}</label>
                                    <input type="text" className="input border-purple-200 focus:border-purple-500"
                                        value={destinationBed} onChange={e => setDestinationBed(e.target.value)}
                                        placeholder={['CC_BLOCO1', 'CC_BLOCO2', 'CC_BLOCO3', 'CC_BLOCO4', '10B1'].includes(destinationSector) ? 'Ex: Sala 03' : ((unidades?.find(u => u.login === destinationSector)?.nome?.toUpperCase().includes('CIRURG') || destinationSector === '09B2') ? 'Ex: Sala 03' : 'Ex: Leito 05')} />
                                </div>
                            </div>
                            {selectedItem?.patient_mv === '99999999' ? (
                                <div className="bg-orange-50 p-3 rounded-lg border border-orange-200">
                                    <h4 className="font-bold text-orange-800 mb-2">Vincular Paciente (Efetivação de Backup)</h4>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        <div>
                                            <label className="label text-orange-800">Nome do Paciente *</label>
                                            <input type="text" className="input border-orange-200 focus:border-orange-500" value={transferPatientName} onChange={e => setTransferPatientName(e.target.value)} placeholder="Ex: João da Silva" />
                                        </div>
                                        <div>
                                            <label className="label text-orange-800">MV do Paciente *</label>
                                            <input type="text" className="input border-orange-200 focus:border-orange-500" value={transferPatientMV} onChange={e => setTransferPatientMV(e.target.value.replace(/\D/g, ''))} placeholder="Ex: 123456" />
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div>
                                    <label className="label text-gray-700">Paciente Vinculado</label>
                                    <input className="input bg-gray-100 text-gray-500 cursor-not-allowed"
                                        value={selectedItem?.patient_mv ? `${selectedItem.patientName || 'Desconhecido'} (MV: ${selectedItem.patient_mv})` : 'Nenhum paciente vinculado'} disabled />
                                    <p className="text-[10px] text-gray-400 mt-1">O paciente não pode ser alterado durante o
                                        remanejamento.</p>
                                </div>
                            )}
                            <div><label className="label text-gray-700">Seu Nome *</label><input
                                className="input border-gray-300" value={collaboratorName} onChange={e =>
                                    setCollaboratorName(e.target.value)} placeholder="Responsável pelo envio" /></div>
                            <div><label className="label text-gray-700">Sua Matrícula *</label><input
                                className="input border-gray-300" value={collaboratorBadge} onChange={e =>
                                    setCollaboratorBadge(e.target.value)} placeholder="Ex: 12345" /></div>
                        </div>
                        <button onClick={confirmTransfer}
                            className="w-full py-3 bg-purple-600 text-white font-bold rounded-xl hover:bg-purple-700 transition-colors shadow-lg shadow-purple-200">Confirmar
                            Remanejamento</button>
                    </div>
                </div>,
                document.body
            )}

            {receiveModalOpen && createPortal(
                <div className="modal-overlay">
                    <div
                        className="bg-white p-6 rounded-2xl shadow-2xl max-w-sm w-full animate-fade-in max-h-[85vh] overflow-y-auto">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className={`text-lg font-bold flex items-center gap-2 ${receiveAction === 'accept'
                                ? 'text-green-600' : 'text-red-600'}`}>
                                {receiveAction === 'accept' ? <>
                                    <CheckCircle size={20} /> Aceitar Equipamento
                                </> : <>
                                    <XCircle size={20} /> Recusar Remanejamento
                                </>}
                            </h3>
                            <button onClick={() => setReceiveModalOpen(false)}>
                                <X className="text-gray-400 hover:text-gray-700" />
                            </button>
                        </div>
                        <div className="bg-gray-50 p-3 rounded-lg mb-4 text-sm text-gray-800 border border-gray-200">
                            <p className="font-bold">{selectedItem?.model}</p>
                            <p className="font-mono">{selectedItem?.tag}</p>
                            <p className="text-gray-500 mt-1">Enviado por: <span
                                className="font-medium text-gray-700">{selectedItem?.transferBy || 'Não identificado'}</span></p>
                        </div>
                        <div className="space-y-4 mb-6">
                            <div><label className="label text-gray-700">Seu Nome *</label><input
                                className="input border-gray-300" value={collaboratorName} onChange={e =>
                                    setCollaboratorName(e.target.value)} placeholder="Responsável pelo recebimento" /></div>
                            <div><label className="label text-gray-700">Sua Matrícula *</label><input
                                className="input border-gray-300" value={collaboratorBadge} onChange={e =>
                                    setCollaboratorBadge(e.target.value)} placeholder="Ex: 12345" /></div>
                        </div>
                        <button onClick={confirmReceive} className={`w-full py-3 text-white font-bold rounded-xl
                            transition-colors shadow-lg ${receiveAction === 'accept'
                                ? 'bg-green-600 hover:bg-green-700 shadow-green-200'
                                : 'bg-red-600 hover:bg-red-700 shadow-red-200'}`}>
                            {receiveAction === 'accept' ? 'Confirmar Aceite' : 'Confirmar Recusa'}
                        </button>
                    </div>
                </div>,
                document.body
            )}

            {receiptModalOpen && createPortal(
                <div className="modal-overlay">
                    <div
                        className="bg-white p-6 rounded-2xl shadow-2xl max-w-sm w-full animate-fade-in max-h-[85vh] overflow-y-auto">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-bold text-blue-600 flex items-center gap-2">
                                <CheckCircle size={20} /> Confirmar Recebimento
                            </h3>
                            <button onClick={() => setReceiptModalOpen(false)}>
                                <X className="text-gray-400 hover:text-gray-700" />
                            </button>
                        </div>
                        <div className="bg-blue-50 p-4 rounded-lg mb-4 text-sm text-blue-800 border border-blue-200">
                            <p className="font-bold text-base mb-2">{selectedItem?.type || 'Equipamento'} {selectedItem?.model ? `- ${selectedItem.model}` : ''}</p>
                            <p className="font-mono text-xl font-bold my-2 text-blue-900 bg-white px-3 py-1.5 rounded-lg border border-blue-200 shadow-sm inline-block">TAG: {selectedItem?.tag}</p>
                            <p className="text-blue-600 mt-2 text-xs">A CEIC informou a entrega deste equipamento na sua
                                unidade. Confirme o recebimento abaixo.</p>
                        </div>
                        <div className="space-y-4 mb-6">
                            <div><label className="label text-gray-700">Seu Nome *</label><input
                                className="input border-gray-300" value={collaboratorName} onChange={e =>
                                    setCollaboratorName(e.target.value)} placeholder="Responsável pelo recebimento" /></div>
                            <div><label className="label text-gray-700">Sua Matrícula *</label><input
                                className="input border-gray-300" value={collaboratorBadge} onChange={e =>
                                    setCollaboratorBadge(e.target.value)} placeholder="Ex: 12345" /></div>
                        </div>
                        <button onClick={confirmReceiptSubmit}
                            disabled={confirmingReceiptTag === selectedItem?.tag}
                            className="w-full py-3 text-white font-bold rounded-xl transition-colors shadow-lg bg-blue-600 hover:bg-blue-700 shadow-blue-200 disabled:opacity-60 disabled:cursor-not-allowed">
                            {confirmingReceiptTag === selectedItem?.tag ? 'Confirmando...' : 'Confirmar Entrega'}
                        </button>
                    </div>
                </div>,
                document.body
            )}

            <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                    <MapPin className="text-blue-600" /> Equipamentos do Setor: {sector}
                </h2>
            </div>

            {!hasAnyEquipment ? <div
                className="p-12 text-center bg-white rounded-2xl border border-gray-100 text-gray-400">
                <Package size={48} className="mx-auto mb-3 opacity-20" />
                <p>Nenhum equipamento registrado nesta área.</p>
            </div> :
                <div className="space-y-8">
                    {Object.keys(groupedEquipments).sort().map(unitName => (
                        <div key={unitName}>
                            {isSupervisor09B2 && (
                                <h2 className="text-xl font-bold text-gray-800 mb-4 border-b border-gray-200 pb-2">
                                    Unidade: {unitName}
                                </h2>
                            )}
                            <div className="space-y-6">
                                {Object.keys(groupedEquipments[unitName]).sort().map(modelName => (
                                    <div key={`${unitName}-${modelName}`}
                                        className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                                        <div className="bg-gray-50 px-4 py-3 border-b border-gray-200 flex items-center gap-2">
                                            <Package className="text-blue-600" size={20} />
                                            <h3 className="font-bold text-gray-800 text-lg">{modelName}</h3>
                                            <span
                                                className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-bold ml-auto">Qtd:
                                                {groupedEquipments[unitName][modelName].length}</span>
                                        </div>
                                        <div className="divide-y divide-gray-100">
                                            {groupedEquipments[unitName][modelName].sort((a, b) => (a.tag || '').localeCompare(b.tag || '')).map(item => {
                                                const pickupRequest = requests.find(r => r.status === 'pickup_requested' && splitTagList(r.equipmentTag).includes(normUpper(item.tag)));
                                                const isPendingPickup = !!pickupRequest;
                                                const isBeingTriaged = item.status === 'pickup_requested' && !isPendingPickup;

                                                const isPendingTransferToMe = (sameText(item.transferTo, sector) || sameText(item.transferTo, userProfile?.login)) && item.transferStatus === 'in_transit';
                                                const isMyItemTransferring = (sameText(item.location, sector) || sameText(item.location, userProfile?.login)) && item.transferStatus === 'in_transit';
                                                const isRejected = (sameText(item.location, sector) || sameText(item.location, userProfile?.login)) && item.transferStatus === 'rejected';
                                                const canTransfer = (sameText(item.location, sector) || sameText(item.location, userProfile?.login)) && (!item.transferStatus || item.transferStatus === 'completed');
                                                const needsReceiptConfirmation = false;

                                                // BUSCA O PEDIDO VINCULADO PARA PEGAR O NOME DO PACIENTE
                                                const pedidoRelacionado = (requests || []).find(r => r.equipmentTag?.includes(normUpper(item.tag)));
                                                const displayPatientName = item.patientName || pedidoRelacionado?.patientName || 'Paciente não identificado';

                                                // Pela nova regra: specificLocation é a sala/leito oficial do equipamento (origem se em trânsito, destino se aceito).
                                                const displayPatientBed = item.specificLocation || item.patientBed || item.patientbed || item.patient_bed || pedidoRelacionado?.patientBed || pedidoRelacionado?.patientbed || pedidoRelacionado?.patient_bed || '';

                                                // Regra de Rótulo (Sala vs Leito)
                                                const sectorUpper = String(sector || userProfile?.login || '').toUpperCase();
                                                const isCCorOBST = sectorUpper.includes('CC_') || sectorUpper === '09B2' || sectorUpper === '10B1' || sectorUpper.includes('OBSTETRICO');
                                                const locLabel = isCCorOBST ? 'Sala' : 'Leito';

                                                return (
                                                    <div key={item.id} className={`p-4 flex flex-col hover:bg-blue-50/30 transition-colors
                                ${isPendingTransferToMe ? 'bg-green-50/30' : ''}`}>
                                                        <div className="flex items-center justify-between">
                                                            <div>
                                                                <div className="flex items-center gap-2">
                                                                    <Tag size={16} className="text-gray-400" />
                                                                    <span
                                                                        className="font-mono font-bold text-gray-700 text-lg">{item.tag}</span>
                                                                    {isPendingTransferToMe && <span
                                                                        className="text-xs bg-purple-100 text-purple-800 border border-purple-200 px-2 py-0.5 rounded-full font-bold shadow-sm animate-pulse">Recebimento
                                                                        Pendente</span>}
                                                                    {isMyItemTransferring && <span
                                                                        className="text-xs bg-orange-100 text-orange-800 border border-orange-200 px-2 py-0.5 rounded-full font-bold">Aguardando
                                                                        aceite em {item.transferTo}{item.transferToBed ? `
                                                (${item.transferToBed})` : ''}</span>}
                                                                    {isRejected && <span
                                                                        className="text-xs bg-red-100 text-red-800 border border-red-200 px-2 py-0.5 rounded-full font-bold animate-pulse">Remanejamento
                                                                        Recusado!</span>}
                                                                </div>
                                                                <div className="text-sm text-gray-500 mt-2 flex flex-wrap items-center gap-3">
                                                                    {item.patient_mv === '99999999' ? (
                                                                        <span className="flex items-center gap-1.5 bg-orange-50 border border-orange-200 px-2.5 py-1 rounded-md text-orange-800 shadow-sm font-bold">
                                                                            <Package size={14} className="text-orange-500" />
                                                                            ESTADO: EQUIPAMENTO DE BACKUP
                                                                        </span>
                                                                    ) : (item.patient_mv || displayPatientName !== 'Paciente não identificado' || displayPatientBed) ? (
                                                                        <span
                                                                            className="flex items-center gap-1.5 bg-gray-50 border border-gray-200 px-2.5 py-1 rounded-md text-gray-700 shadow-sm">
                                                                            <User size={14} className="text-blue-500" />
                                                                            <span className="font-bold">{displayPatientName}</span>
                                                                            <span className="text-xs text-gray-400 font-mono">
                                                                                ({item.patient_mv ? `MV: ${item.patient_mv}` : 'MV: N/D'}{displayPatientBed ? ` | ${locLabel}: ${displayPatientBed}` : ''})
                                                                            </span>
                                                                        </span>
                                                                    ) : null}

                                                                    {item.pairedCassete && (
                                                                        <span className="flex items-center gap-1.5 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-md text-blue-800 shadow-sm text-xs font-medium">
                                                                            <Tag size={12} className="text-blue-500" />
                                                                            Cassete Vinculado: <span className="font-bold font-mono">{item.pairedCassete.tag}</span>
                                                                        </span>
                                                                    )}
                                                                    {item.pairedUmidificador && (
                                                                        <span className="flex items-center gap-1.5 bg-green-50 border border-green-200 px-2.5 py-1 rounded-md text-green-800 shadow-sm text-xs font-medium">
                                                                            <Tag size={12} className="text-green-500" />
                                                                            Umidificador Vinculado: <span className="font-bold font-mono">{item.pairedUmidificador.tag}</span>
                                                                        </span>
                                                                    )}
                                                                    {item.pairedCapnoCabo && (
                                                                        <span className="flex items-center gap-1.5 bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-md text-teal-800 shadow-sm text-xs font-medium">
                                                                            <Tag size={12} className="text-teal-500" />
                                                                            Cabo Vinculado: <span className="font-bold font-mono">{item.pairedCapnoCabo.tag}</span>
                                                                        </span>
                                                                    )}
                                                                    {item.pairedCapnoCelula && (
                                                                        <span className="flex items-center gap-1.5 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-md text-indigo-800 shadow-sm text-xs font-medium">
                                                                            <Tag size={12} className="text-indigo-500" />
                                                                            Célula Vinculada: <span className="font-bold font-mono">{item.pairedCapnoCelula.tag}</span>
                                                                        </span>
                                                                    )}
                                                                    {item.pairedModuloMultiparametrico && (
                                                                        <span className="flex items-center gap-1.5 bg-purple-50 border border-purple-200 px-2.5 py-1 rounded-md text-purple-800 shadow-sm text-xs font-medium">
                                                                            <Tag size={12} className="text-purple-500" />
                                                                            Módulo Multiparamétrico Vinculado: <span className="font-bold font-mono">{item.pairedModuloMultiparametrico.tag}</span>
                                                                        </span>
                                                                    )}
                                                                    {isPendingTransferToMe && <span
                                                                        className="text-gray-600 font-medium ml-2 flex items-center gap-1"><MapPin size={14} /> Origem:
                                                                        {item.location} {item.specificLocation ? `- Sala/Leito: ${item.specificLocation}` : ''}</span>}
                                                                </div>
                                                            </div>

                                                            {isPendingPickup ? (
                                                                <div className="mt-2 p-2 bg-blue-50 text-blue-800 text-sm rounded border border-blue-200">
                                                                    <strong>Instrução de Devolução:</strong> {pickupRequest?.catalogo_equipamentos?.instrucao_devolucao || "O equipamento deverá ser entregue na CEIC o mais breve possível, em até 2h."}
                                                                </div>
                                                            ) : isBeingTriaged ? (
                                                                <div className="mt-2 p-3 bg-purple-50 text-purple-800 text-sm rounded border border-purple-200 font-medium">
                                                                    Equipamento recepcionado na CEIC
                                                                </div>
                                                            ) : (
                                                                <div className="flex items-center gap-2">
                                                                    {isPendingTransferToMe ? (
                                                                        <button onClick={() => handleConfirmTransferClick(item)} className="flex items-center gap-2 px-3 py-2 bg-green-50 text-green-700 rounded-lg border border-green-200 hover:bg-green-100 font-bold text-sm transition-colors shadow-sm">
                                                                            <CheckCircle size={16} /> Aceitar
                                                                        </button>
                                                                    ) : isMyItemTransferring ? (
                                                                        <span className="text-sm text-gray-400 font-medium italic mr-2">Bloqueado em
                                                                            trânsito...</span>
                                                                    ) : needsReceiptConfirmation ? (
                                                                        !isSupervisor09B2 && (
                                                                            <button onClick={() => handleReceiptClick(item)} disabled={confirmingReceiptTag === item.tag} className="flex items-center gap-2 px-3 py-2 bg-blue-50 text-blue-700 rounded-lg border border-blue-200 hover:bg-blue-100 font-bold text-sm transition-colors shadow-sm disabled:opacity-60 disabled:cursor-not-allowed">
                                                                                <CheckCircle size={16} /> {confirmingReceiptTag === item.tag ? 'Confirmando...' : 'Confirmar Recebimento'}
                                                                            </button>
                                                                        )
                                                                    ) : (
                                                                        !isSupervisor09B2 && (
                                                                            <>
                                                                                <button onClick={() => handleTransferClick(item)} className="flex items-center gap-2 px-3 py-2 bg-purple-50 text-purple-700 rounded-lg border border-purple-200 hover:bg-purple-100 font-bold text-sm transition-colors shadow-sm">
                                                                                    <Send size={16} /> Remanejar
                                                                                </button>
                                                                                <button onClick={() => handleReturnClick(item)} className="flex items-center gap-2 px-3 py-2 bg-red-50 text-red-600 rounded-lg border border-red-100 hover:bg-red-100 font-bold text-sm transition-colors shadow-sm">
                                                                                    <LogOut size={16} /> Devolver
                                                                                </button>
                                                                            </>
                                                                        )
                                                                    )}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            }
        </div>
    );
};

export default MyAreaEquipmentView;
