import { useState } from 'react';
import { AlertTriangle, CheckCircle, List, X, Edit } from 'lucide-react';

export const AdminOcorrencias = ({ inventory, onUpdateNotification, onUpdateServiceRequest, showNotification }) => {
    const [editingId, setEditingId] = useState(null);
    const [notifNumber, setNotifNumber] = useState('');

    const [editingReqId, setEditingReqId] = useState(null);
    const [reqNum, setReqNum] = useState('');

    const occurrences = inventory.filter(i => i.status === 'maintenance');

    const total = occurrences.length;
    const withDamage = occurrences.filter(i => i.patientDamage).length;
    const notified = occurrences.filter(i => i.unitNotified || i.notificationNumber).length;

    return (
        <div className="space-y-6 pb-20 animate-fade-in max-w-6xl mx-auto">
            <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                <AlertTriangle className="text-red-600" /> Gestão de Ocorrências e Danos
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div
                    className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 border-l-4 border-l-orange-500">
                    <p className="text-xs font-bold text-gray-500 uppercase">Equip. em Manutenção</p>
                    <p className="text-3xl font-black text-gray-800 mt-1">{total}</p>
                </div>
                <div
                    className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 border-l-4 border-l-red-500">
                    <p className="text-xs font-bold text-gray-500 uppercase">Dano ao Paciente Relatado</p>
                    <p className="text-3xl font-black text-red-600 mt-1">{withDamage}</p>
                </div>
                <div
                    className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 border-l-4 border-l-purple-500">
                    <p className="text-xs font-bold text-gray-500 uppercase">Notificados no Sistema</p>
                    <p className="text-3xl font-black text-purple-600 mt-1">{notified}</p>
                </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="p-4 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                    <h3 className="font-bold text-gray-700 flex items-center gap-2">
                        <List size={18} /> Relatório de Quebras e Avarias (Ativas)
                    </h3>
                    <span className="text-xs text-gray-500 bg-gray-200 px-2 py-1 rounded font-bold">{total}
                        Registros</span>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-white border-b border-gray-200">
                            <tr>
                                <th className="p-4 font-bold text-gray-500 uppercase">Data/Hora</th>
                                <th className="p-4 font-bold text-gray-500 uppercase">Equipamento</th>
                                <th className="p-4 font-bold text-gray-500 uppercase">Setor de Origem</th>
                                <th className="p-4 font-bold text-gray-500 uppercase">Defeito Relatado na Triagem
                                </th>
                                <th className="p-4 font-bold text-gray-500 uppercase">Nº Notificação</th>
                                <th className="p-4 font-bold text-gray-500 uppercase">Req. Serviço (OS)</th>
                                <th className="p-4 font-bold text-gray-500 uppercase">Dano?</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 bg-white">
                            {occurrences.length > 0 ? occurrences.map(item => (
                                <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                                    <td className="p-4 text-gray-600 font-medium">
                                        {item.returnDate ? new Date(item.returnDate).toLocaleDateString() : '-'}
                                        <span className="block text-xs text-gray-400 font-normal">{item.returnDate ? new
                                            Date(item.returnDate).toLocaleTimeString([], {
                                                hour: '2-digit',
                                                minute: '2-digit'
                                            }) : ''}</span>
                                    </td>
                                    <td className="p-4">
                                        <div className="font-mono font-bold text-gray-800 text-sm">{item.tag}</div>
                                        <div className="text-xs font-bold text-gray-500">{item.type}</div>
                                    </td>
                                    <td className="p-4 font-bold text-blue-700">{item.previousLocation || 'Não informada'}</td>
                                    <td className="p-4 text-gray-600 italic max-w-xs" title={item.defectDescription}>
                                        "{item.defectDescription || 'Sem descrição'}"</td>
                                    <td className="p-4 w-48">
                                        {editingId === item.id ? (
                                            <div className="flex items-center gap-2 animate-fade-in">
                                                <input type="text"
                                                    className="input py-1 px-2 text-sm w-32 border-gray-300 focus:border-purple-500 focus:ring-purple-500"
                                                    value={notifNumber} onChange={(e) => setNotifNumber(e.target.value)}
                                                    placeholder="Nº Notificação" autoFocus />
                                                <button onClick={() => {
                                                    onUpdateNotification(item.id, notifNumber);
                                                    setEditingId(null); showNotification('success', 'Notificação atualizada!');
                                                }} className="p-1.5 bg-green-100 text-green-700 rounded-lg hover:bg-green-200 transition-colors" title="Salvar">
                                                    <CheckCircle size={16} />
                                                </button>
                                                <button onClick={() => setEditingId(null)} className="p-1.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                                                    title="Cancelar">
                                                    <X size={16} />
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="flex items-center justify-between group">
                                                <div>
                                                    {item.unitNotified || item.notificationNumber
                                                        ? <span
                                                            className="bg-purple-100 text-purple-800 text-xs font-bold px-2 py-1 rounded border border-purple-200">{item.notificationNumber
                                                                || 'Registrada'}</span>
                                                        : <span className="text-gray-400 text-xs">Não houve</span>}
                                                </div>
                                                <button onClick={() => {
                                                    setEditingId(item.id);
                                                    setNotifNumber(item.notificationNumber || '');
                                                }} className="p-1.5 text-purple-600 bg-purple-50 hover:bg-purple-100 rounded-lg transition-colors border border-purple-100"
                                                    title="Editar/Adicionar Notificação">
                                                    <Edit size={16} />
                                                </button>
                                            </div>
                                        )}
                                    </td>
                                    <td className="p-4 w-48">
                                        {editingReqId === item.id ? (
                                            <div className="flex items-center gap-2 animate-fade-in">
                                                <input type="text"
                                                    className="input py-1 px-2 text-sm w-32 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                                                    value={reqNum} onChange={(e) => setReqNum(e.target.value)}
                                                    placeholder="Nº OS" autoFocus />
                                                <button onClick={() => {
                                                    onUpdateServiceRequest(item.id, reqNum);
                                                    setEditingReqId(null); showNotification('success', 'Requisição atualizada!');
                                                }} className="p-1.5 bg-green-100 text-green-700 rounded-lg hover:bg-green-200 transition-colors" title="Salvar">
                                                    <CheckCircle size={16} />
                                                </button>
                                                <button onClick={() => setEditingReqId(null)} className="p-1.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                                                    title="Cancelar">
                                                    <X size={16} />
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="flex items-center justify-between group">
                                                <div>
                                                    {item.serviceRequestNumber
                                                        ? <span
                                                            className="bg-blue-100 text-blue-800 text-xs font-bold px-2 py-1 rounded border border-blue-200">{item.serviceRequestNumber}</span>
                                                        : <span className="text-gray-400 text-xs">Pendente</span>}
                                                </div>
                                                <button onClick={() => {
                                                    setEditingReqId(item.id);
                                                    setReqNum(item.serviceRequestNumber || '');
                                                }} className="p-1.5 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors border border-blue-100"
                                                    title="Editar/Adicionar Requisição">
                                                    <Edit size={16} />
                                                </button>
                                            </div>
                                        )}
                                    </td>
                                    <td className="p-4">
                                        {item.patientDamage
                                            ? <span
                                                className="bg-red-100 text-red-800 text-xs font-bold px-2 py-1 rounded border border-red-200 flex items-center w-max gap-1">
                                                <AlertTriangle size={12} /> SIM
                                            </span>
                                            : <span
                                                className="bg-gray-100 text-gray-600 text-xs font-bold px-2 py-1 rounded border border-gray-200">NÃO</span>}
                                    </td>
                                </tr>
                            )) : (
                                <tr>
                                    <td colSpan="7" className="p-12 text-center text-gray-500">
                                        <CheckCircle size={48} className="mx-auto mb-3 opacity-20 text-green-500" />
                                        Nenhuma ocorrência ou equipamento quebrado no momento.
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
