import { useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle, X, Wrench } from 'lucide-react';

export const MaintenanceView = ({ inventory, onReturn, showNotification, onBack }) => {
    const maintenanceItems = inventory.filter(i => i.status === 'maintenance');
    const [modalItem, setModalItem] = useState(null);

    const [returner, setReturner] = useState('');
    const [receiver, setReceiver] = useState('');
    const [badge, setBadge] = useState('');
    const [notes, setNotes] = useState('');

    const confirmReturn = () => {
        if (!returner || !receiver || !badge) {
            showNotification('error', 'Preencha os campos obrigatórios (Quem devolveu, Quem recebeu e Matrícula).');
            return;
        }
        onReturn(modalItem.id, { returner, receiver, badge, notes });
        setModalItem(null); setReturner(''); setReceiver(''); setBadge(''); setNotes('');
    };

    return (
        <div className="pb-20 animate-fade-in max-w-6xl mx-auto">
            {modalItem && createPortal(
                <div className="modal-overlay z-50">
                    <div className="bg-white p-6 rounded-2xl shadow-2xl max-w-md w-full animate-fade-in max-h-[85vh] overflow-y-auto">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-bold text-orange-600 flex items-center gap-2">
                                <Wrench size={20} /> Retorno de Manutenção
                            </h3>
                            <button onClick={() => setModalItem(null)} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
                        </div>
                        <div className="bg-orange-50 p-3 rounded-lg mb-5 text-sm text-orange-800 border border-orange-100">
                            <p className="font-bold text-base">{modalItem.model}</p>
                            <p className="font-mono">{modalItem.tag}</p>
                        </div>
                        <div className="space-y-4 mb-6">
                            <div>
                                <label className="label text-gray-700">Quem devolveu? (Técnico/Empresa) *</label>
                                <input className="input border-gray-300 focus:border-orange-500 focus:ring-orange-500" value={returner} onChange={e => setReturner(e.target.value)} placeholder="Nome do técnico" required />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="label text-gray-700">Quem recebeu? *</label>
                                    <input className="input border-gray-300 focus:border-orange-500 focus:ring-orange-500" value={receiver} onChange={e => setReceiver(e.target.value)} placeholder="Seu nome" required />
                                </div>
                                <div>
                                    <label className="label text-gray-700">Sua Matrícula *</label>
                                    <input className="input border-gray-300 focus:border-orange-500 focus:ring-orange-500" value={badge} onChange={e => setBadge(e.target.value)} placeholder="Ex: 12345" required />
                                </div>
                            </div>
                            <div>
                                <label className="label text-gray-700">Observações (Opcional)</label>
                                <textarea className="input border-gray-300 focus:border-orange-500 focus:ring-orange-500" rows="3" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Detalhes do reparo efetuado, peças substituídas..."></textarea>
                            </div>
                        </div>
                        <div className="flex gap-3">
                            <button onClick={() => setModalItem(null)} className="flex-1 py-3 text-gray-600 font-bold bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors">Cancelar</button>
                            <button onClick={confirmReturn}
                                className="flex-[2] py-3 bg-orange-600 text-white font-bold rounded-xl hover:bg-orange-700 transition-colors shadow-lg shadow-orange-200 flex justify-center items-center">Confirmar
                                Retorno</button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold text-gray-800 flex items-center">
                    <Wrench className="mr-2 text-orange-600" /> Equipamentos em Manutenção
                </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {maintenanceItems.map(item => (
                    <div key={item.id}
                        className="bg-white p-5 rounded-xl shadow-sm border border-orange-200 relative flex flex-col">
                        <div className="flex justify-between items-start mb-4">
                            <div>
                                <h3 className="font-bold text-xl text-gray-800">{item.tag}</h3>
                                <p className="text-sm font-medium text-gray-500">{item.model}</p>
                            </div>
                            <span
                                className="bg-red-50 text-red-700 text-xs px-2 py-1 rounded font-bold border border-red-100 flex items-center gap-1">
                                <AlertTriangle size={12} /> Com Defeito
                            </span>
                        </div>

                        <div
                            className="bg-gray-50 p-3 rounded-lg text-sm text-gray-700 space-y-2 border border-gray-100 flex-1">
                            <p><span className="font-bold text-gray-500">Data de Parada:</span> {item.returnDate ? new
                                Date(item.returnDate).toLocaleDateString() : 'Desconhecida'}</p>
                            <p><span className="font-bold text-gray-500">Origem do Equipamento:</span> <span
                                className="text-blue-700 font-medium">{item.previousLocation || 'Não informada'}</span></p>
                            <div className="pt-2 border-t border-gray-200">
                                <p><span className="font-bold text-gray-500 block mb-1">Descrição do Defeito:</span>
                                    <span className="italic">"{item.defectDescription || 'Sem descrição'}"</span></p>
                            </div>
                            <div className="pt-2 border-t border-gray-200 flex justify-between items-center">
                                <span className="font-bold text-gray-500">Notificação Unidade:</span>
                                {item.unitNotified ? (
                                    <span
                                        className="font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-100">{item.notificationNumber
                                            || 'Registrada'}</span>
                                ) : (
                                    <span className="text-gray-400">Não Houve</span>
                                )}
                            </div>
                        </div>

                        <button onClick={() => setModalItem(item)} className="w-full mt-4 h-[44px] bg-orange-600 text-white rounded-lg text-sm font-bold hover:bg-orange-700 flex items-center justify-center shadow-orange-100 shadow-lg transition-colors">
                            <Wrench size={16} className="mr-2" /> REGISTRAR RETORNO DA MANUTENÇÃO
                        </button>
                    </div>
                ))}
                {maintenanceItems.length === 0 && <div
                    className="col-span-full p-12 text-center text-gray-400 border-2 border-dashed border-gray-200 rounded-xl flex flex-col items-center">
                    <CheckCircle size={48} className="mb-3 opacity-20 text-green-500" />
                    <p className="text-lg">Nenhum equipamento em manutenção.</p>
                </div>}
            </div>
        </div>
    );
};

export default MaintenanceView;
