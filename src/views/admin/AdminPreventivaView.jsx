import { useState } from 'react';
import { AlertTriangle, Clock, CheckCircle, MapPin, CalendarClock } from 'lucide-react';
import { StatusBadge } from '../../components/SharedUI';
import { formatItemLocation, formatElapsed } from '../../utils/helpers';

export const AdminPreventivaView = ({ inventory, onSchedule, onSegregate, onComplete }) => {
    const [tagsInput, setTagsInput] = useState('');
    const [activeTab, setActiveTab] = useState('agendados');

    const scheduledItems = inventory.filter(i => i.preventiveScheduled && i.status !==
        'preventive');
    const segregatedItems = inventory.filter(i => i.status === 'preventive');

    const handleSchedule = () => {
        if (!tagsInput.trim()) return;
        onSchedule(tagsInput);
        setTagsInput('');
    };

    return (
        <div className="space-y-6 pb-20 animate-fade-in max-w-6xl mx-auto">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                    <CalendarClock className="text-orange-600" /> Plano de Manutenção Preventiva
                </h2>
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                <div className="flex items-start gap-4 mb-4">
                    <div className="p-3 bg-orange-50 text-orange-600 rounded-xl">
                        <AlertTriangle size={24} />
                    </div>
                    <div>
                        <h3 className="font-bold text-gray-800">Agendar Alerta de Recolhimento</h3>
                        <p className="text-sm text-gray-600 mt-1">
                            Insira as TAGs dos equipamentos que devem passar por preventiva neste
                            mês.
                            O sistema bloqueará a liberação destes itens. Cole a lista separada por
                            vírgulas ou quebras de linha.
                        </p>
                    </div>
                </div>
                <div className="flex flex-col md:flex-row gap-4">
                    <textarea className="input flex-1 min-h-[80px] font-mono text-sm"
                        placeholder="Ex: EVEN0001, EAFQ0002&#10;EVEN0039" value={tagsInput}
                        onChange={(e) => setTagsInput(e.target.value)}
                    ></textarea>
                    <button onClick={handleSchedule}
                        className="btn-primary bg-orange-600 hover:bg-orange-700 shadow-md shadow-orange-200 h-auto md:w-48 whitespace-nowrap flex flex-col items-center justify-center gap-1">
                        <CalendarClock size={20} />
                        <span>Agendar Preventiva</span>
                    </button>
                </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="flex border-b border-gray-200">
                    <button onClick={() => setActiveTab('agendados')}
                        className={`flex-1 py-4 text-sm font-bold transition-colors ${activeTab ===
                            'agendados' ? 'text-orange-600 border-b-2 border-orange-600 bg-orange-50/30'
                            : 'text-gray-500 hover:bg-gray-50'}`}
                    >
                        <span className="flex items-center justify-center gap-2">
                            Aguardando Segregação <span
                                className="bg-gray-200 text-gray-700 py-0.5 px-2 rounded-full text-xs">{scheduledItems.length}</span>
                        </span>
                    </button>
                    <button onClick={() => setActiveTab('segregados')}
                        className={`flex-1 py-4 text-sm font-bold transition-colors ${activeTab ===
                            'segregados' ? 'text-teal-600 border-b-2 border-teal-600 bg-teal-50/30' :
                            'text-gray-500 hover:bg-gray-50'}`}
                    >
                        <span className="flex items-center justify-center gap-2">
                            Segregados (Parados) <span
                                className="bg-gray-200 text-gray-700 py-0.5 px-2 rounded-full text-xs">{segregatedItems.length}</span>
                        </span>
                    </button>
                </div>

                <div className="p-0">
                    {activeTab === 'agendados' && (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left">
                                <thead className="bg-gray-50 border-b border-gray-100">
                                    <tr>
                                        <th className="p-4 text-xs font-bold text-gray-500 uppercase">
                                            Equipamento</th>
                                        <th className="p-4 text-xs font-bold text-gray-500 uppercase">
                                            Status Atual / Local</th>
                                        <th className="p-4 text-xs font-bold text-gray-500 uppercase">
                                            Ação Imediata</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 bg-white">
                                    {scheduledItems.length > 0 ? scheduledItems.map(item => (
                                        <tr key={item.id}
                                            className="hover:bg-orange-50/30 transition-colors">
                                            <td className="p-4">
                                                <span
                                                    className="font-mono font-bold text-gray-800 block">{item.tag}</span>
                                                <span className="text-sm text-gray-500">{item.model}</span>
                                            </td>
                                            <td className="p-4">
                                                <StatusBadge status={item.status} />
                                                <div
                                                    className="text-sm text-gray-600 mt-1 flex items-center gap-1">
                                                    <MapPin size={14} /> {formatItemLocation(item)}
                                                </div>
                                            </td>
                                            <td className="p-4">
                                                {item.status === 'available' ? (
                                                    <button onClick={() => onSegregate(item.tag)} className="px-4 py-2 bg-orange-100 text-orange-800 font-bold text-sm rounded-lg hover:bg-orange-200 border border-orange-200 shadow-sm transition-colors flex items-center gap-2">
                                                        <AlertTriangle size={16} /> Confirmar Segregação
                                                    </button>
                                                ) : (
                                                    <span className="text-xs text-gray-400 italic">Retenção
                                                        automática ao retornar.</span>
                                                )}
                                            </td>
                                        </tr>
                                    )) : (
                                        <tr>
                                            <td colSpan="3" className="p-12 text-center text-gray-400">
                                                Nenhum alerta de preventiva aguardando recolhimento.</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {activeTab === 'segregados' && (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left">
                                <thead className="bg-gray-50 border-b border-gray-100">
                                    <tr>
                                        <th className="p-4 text-xs font-bold text-gray-500 uppercase">
                                            Equipamento</th>
                                        <th className="p-4 text-xs font-bold text-gray-500 uppercase">
                                            Data da Segregação</th>
                                        <th className="p-4 text-xs font-bold text-gray-500 uppercase">
                                            Tempo Parado</th>
                                        <th className="p-4 text-xs font-bold text-gray-500 uppercase">
                                            Ação</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 bg-white">
                                    {segregatedItems.length > 0 ? segregatedItems.map(item => (
                                        <tr key={item.id} className="hover:bg-teal-50/30 transition-colors">
                                            <td className="p-4">
                                                <span
                                                    className="font-mono font-bold text-gray-800 block">{item.tag}</span>
                                                <span className="text-sm text-gray-500">{item.model}</span>
                                            </td>
                                            <td className="p-4 text-sm text-gray-600">
                                                {item.preventiveSegregatedAt ? new
                                                    Date(item.preventiveSegregatedAt).toLocaleString() : 'Não registrada'}
                                            </td>
                                            <td className="p-4">
                                                <span
                                                    className="px-2 py-1 bg-red-50 text-red-700 text-xs font-bold border border-red-200 rounded-lg flex items-center w-max gap-1">
                                                    <Clock size={14} />
                                                    {formatElapsed(item.preventiveSegregatedAt ||
                                                        item.preventiveScheduledAt)}
                                                </span>
                                            </td>
                                            <td className="p-4">
                                                <button onClick={() => {
                                                    if (window.confirm(`Deseja concluir a
                                                                preventiva e liberar o equipamento ${item.tag} para
                                                                uso?`)) onComplete(item.tag)
                                                }} className="px-4 py-2 bg-teal-600 text-white font-bold text-sm rounded-lg hover:bg-teal-700 shadow-sm shadow-teal-200 transition-colors flex items-center gap-2">
                                                    <CheckCircle size={16} /> Concluir e Liberar
                                                </button>
                                            </td>
                                        </tr>
                                    )) : (
                                        <tr>
                                            <td colSpan="4" className="p-12 text-center text-gray-400">
                                                Nenhum equipamento retido aguardando manutenção preventiva.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default AdminPreventivaView;
