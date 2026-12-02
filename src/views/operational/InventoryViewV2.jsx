import { useState, useMemo } from 'react';
import { Package, List } from 'lucide-react';
import { trimText, sameText } from '../../utils/helpers';
import { StatusBadge } from '../../components/SharedUI';

export const InventoryViewV2 = ({ inventory }) => {
    const [selectedType, setSelectedType] = useState('');
    const [selectedLocation, setSelectedLocation] = useState('');

    const getStatusLabel = (status) => {
        const config = {
            available: 'Disponível',
            in_use: 'Em Uso',
            allocated: 'Em Uso',
            pickup_requested: 'Devolução Solicitada',
            maintenance: 'Manutenção',
            cleaning: 'Higienização',
            preventive: 'Ag. Preventiva',
            irregular: 'Irregular',
            backup: 'Backup (Restrito)',
            inactive: 'Inativo'
        };
        return config[status] || status || 'Disponível';
    };

    const types = useMemo(() => Array.from(new Set((inventory || []).filter(item => item.status !== 'inativo' && item.status !== 'inactive').map(item => item.type || 'OUTROS'))).sort(), [inventory]);
    const locations = useMemo(() => Array.from(new Set((inventory || []).filter(item => item.status !== 'inativo' && item.status !== 'inactive').map(item => trimText(item.location)).filter(Boolean))).sort(), [inventory]);

    const filteredItems = useMemo(() => {
        return (inventory || [])
            .filter(item => item.status !== 'inativo' && item.status !== 'inactive')
            .filter(item => !selectedType || item.type === selectedType)
            .filter(item => !selectedLocation || sameText(item.location, selectedLocation))
            .slice()
            .sort((a, b) => `${a.type || ''}${a.tag || ''}`.localeCompare(`${b.type || ''}${b.tag || ''}`));
    }, [inventory, selectedType, selectedLocation]);

    const availableCount = filteredItems.filter(i => i.status === 'available').length;

    const exportRows = useMemo(() => {
        return filteredItems.map(item => ({
            TAG: item.tag || '-',
            TIPO: item.type || '-',
            MODELO: item.model || '-',
            STATUS: getStatusLabel(item.status), // AGORA USA O STATUS REAL
            LOCAL: item.status === 'available' ? 'CEIC' : (item.location || 'CEIC'),
            MV_ATUAL: ['allocated', 'in_use', 'pickup_requested'].includes(item.status) ? (item.patient_mv || '-') : '-',
            TEMPO: ['allocated', 'in_use', 'pickup_requested'].includes(item.status) && item.in_use_since
                ? `${Math.floor((new Date() - new Date(item.in_use_since)) / (1000 * 60 * 60 * 24))} dias`
                : '-'
        }));
    }, [filteredItems]);

    const escapeCsv = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;

    const handleExportExcel = () => {
        if (exportRows.length === 0) return;
        const headers = ['TAG', 'TIPO', 'MODELO', 'STATUS', 'LOCAL', 'MV_ATUAL', 'TEMPO'];
        const csv = [headers.join(','), ...exportRows.map(row => headers.map(header => escapeCsv(row[header])).join(','))].join('\n');
        const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `estoque-central-${Date.now()}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const handleExportPdf = () => {
        const printWindow = window.open('', '', 'width=800,height=600');
        if (!printWindow) {
            alert("O navegador bloqueou a janela pop-up. Permita pop-ups para gerar o PDF.");
            return;
        }

        const now = new Date().toLocaleString('pt-BR');
        const total = filteredItems.length;
        const available = availableCount;
        const titleStr = 'Relatório de Estoque CEIC';

        let tableRows = '';
        filteredItems.forEach(item => {
            const isScheduled = (item.preventiveScheduled && item.status !== 'preventive') ? 'Sim' : 'Não';
            const statusLabel = getStatusLabel(item.status);
            const locationLabel = item.status === 'available' ? 'CEIC' : (item.location || 'CEIC');
            const mvLabel = ['allocated', 'in_use', 'pickup_requested'].includes(item.status) ? (item.patient_mv || '-') : '-';
            const timeLabel = ['allocated', 'in_use', 'pickup_requested'].includes(item.status) && item.in_use_since
                ? `${Math.floor((new Date() - new Date(item.in_use_since)) / (1000 * 60 * 60 * 24))} dias`
                : '-';

            tableRows += "<tr>";
            tableRows += "<td>" + (item.tag || '') + "</td>";
            tableRows += "<td>" + (item.type || '-') + "</td>";
            tableRows += "<td>" + (item.model || '-') + "</td>";
            tableRows += "<td>" + statusLabel + " / " + locationLabel + "</td>";
            tableRows += "<td>" + mvLabel + "</td>";
            tableRows += "<td>" + timeLabel + "</td>";
            tableRows += "<td>" + isScheduled + "</td>";
            tableRows += "</tr>";
        });

        // Truque anti-Live Server aplicado aqui nas tags body e html
        const htmlString = "<!DOCTYPE html>\n<html lang='pt-BR'><head><title>" + titleStr + "</title>" +
            "<style>body{font-family:Arial,sans-serif;padding:20px;color:#333}h1{color:#4F46E5;margin-bottom:5px}.meta{font-size:14px;color:#666;margin-bottom:20px}table{width:100%;border-collapse:collapse;margin-top:10px;font-size:12px}th,td{border:1px solid #ddd;padding:8px;text-align:left}th{background-color:#f3f4f6;font-weight:bold}</style>" +
            "</head><bo" + "dy><h1>" + titleStr + "</h1><div class='meta'><p><strong>Gerado em:</strong> " + now + "</p><p><strong>Filtros aplicados:</strong> Tipo: " + (selectedType || 'Todos') + " | Local: " + (selectedLocation || 'Todos') + "</p><p><strong>Resumo:</strong> " + total + " itens listados (" + available + " disponíveis)</p></div>" +
            "<table><thead><tr><th>TAG</th><th>Tipo</th><th>Modelo</th><th>Status / Local</th><th>MV Atual</th><th>Tempo em Uso</th><th>Ag. Preventiva?</th></tr></thead><tbody>" + tableRows + "</tbody></table></bo" + "dy></ht" + "ml>";

        printWindow.document.open();
        printWindow.document.write(htmlString);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => printWindow.print(), 250);
    };

    return (
        <div className="pb-20 animate-fade-in">
            <h2 className="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-2">
                <Package className="text-blue-600" /> Estoque Central
            </h2>

            <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 mb-6 relative z-10 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className="label text-gray-700 font-bold mb-2">Filtrar por Tipo de Equipamento:</label>
                        <select className="input bg-gray-50 border-gray-300 text-gray-800 font-medium" value={selectedType} onChange={(e) => setSelectedType(e.target.value)}>
                            <option value="">Todos os tipos</option>
                            {types.map(type => <option key={type} value={type}>{type}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="label text-gray-700 font-bold mb-2">Filtrar por Local:</label>
                        <select className="input bg-gray-50 border-gray-300 text-gray-800 font-medium" value={selectedLocation} onChange={(e) => setSelectedLocation(e.target.value)}>
                            <option value="">Todos os locais</option>
                            {locations.map(location => <option key={location} value={location}>{location}</option>)}
                        </select>
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex gap-2 flex-wrap">
                        <span className="text-sm bg-blue-100 text-blue-800 px-3 py-1.5 rounded-lg font-bold border border-blue-200">Total filtrado: {filteredItems.length}</span>
                        <span className="text-sm bg-green-100 text-green-800 px-3 py-1.5 rounded-lg font-bold border border-green-200">Disponíveis: {availableCount}</span>
                    </div>
                    <div className="flex gap-2">
                        <button onClick={handleExportExcel} disabled={exportRows.length === 0} className="px-4 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 font-bold text-sm hover:bg-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed">Exportar Excel</button>
                        <button onClick={handleExportPdf} disabled={exportRows.length === 0} className="px-4 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 font-bold text-sm hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed">Exportar PDF</button>
                    </div>
                </div>
            </div>

            {filteredItems.length > 0 ? (
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden animate-fade-in">
                    <div className="p-4 bg-gray-50 border-b border-gray-200 flex items-center justify-between flex-wrap gap-4">
                        <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                            <List size={20} className="text-blue-600" /> Relatório do Estoque
                        </h3>
                        <div className="text-sm text-gray-500">Tipo: <span className="font-bold text-gray-700">{selectedType || 'Todos'}</span> | Local: <span className="font-bold text-gray-700">{selectedLocation || 'Todos'}</span></div>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="bg-white border-b border-gray-200">
                                <tr>
                                    <th className="p-4 text-xs font-bold text-gray-500 uppercase">Tag</th>
                                    <th className="p-4 text-xs font-bold text-gray-500 uppercase">Tipo</th>
                                    <th className="p-4 text-xs font-bold text-gray-500 uppercase">Modelo</th>
                                    <th className="p-4 text-xs font-bold text-gray-500 uppercase">Status</th>
                                    <th className="p-4 text-xs font-bold text-gray-500 uppercase">Local</th>
                                    <th className="p-4 text-xs font-bold text-gray-500 uppercase">MV Atual</th>
                                    <th className="p-4 text-xs font-bold text-gray-500 uppercase">Tempo</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 bg-white">
                                {filteredItems.map(item => (
                                    <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                                        <td className="p-4 font-mono text-sm relative">
                                            {item.tag}
                                            {item.preventiveScheduled && item.status !== 'preventive' && <span
                                                className="absolute -top-1 -right-1 flex h-3 w-3"><span
                                                    className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75"></span><span
                                                        className="relative inline-flex rounded-full h-3 w-3 bg-orange-500"
                                                        title="Retido para Preventiva"></span></span>}
                                        </td>
                                        <td className="p-4 text-sm font-bold text-gray-700">{item.type || '-'}</td>
                                        <td className="p-4 text-sm font-bold text-gray-700">{item.model || '-'}</td>
                                        <td className="p-4">
                                            <StatusBadge status={item.status} />
                                        </td>
                                        <td className="p-4 text-sm font-bold">
                                            {item.status === 'available' ? 'CEIC' : (item.location || 'CEIC')}
                                        </td>
                                        <td className="p-4 text-sm font-mono text-gray-500">
                                            {['allocated', 'in_use', 'pickup_requested'].includes(item.status) ? (item.patient_mv || '-') : '-'}
                                        </td>
                                        <td className="p-4 text-sm text-gray-600">
                                            {['allocated', 'in_use', 'pickup_requested'].includes(item.status) && item.in_use_since ? (
                                                `${Math.floor((new Date() - new Date(item.in_use_since)) / (1000 * 60 * 60 * 24))} dias`
                                            ) : '-'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : (
                <div className="p-12 text-center text-gray-400 bg-white rounded-xl shadow-sm border-2 border-dashed border-gray-200 animate-fade-in">
                    <Package size={48} className="mx-auto mb-4 opacity-20" />
                    <p className="text-lg font-medium text-gray-500">Nenhum equipamento encontrado.</p>
                    <p className="text-sm mt-1">Ajuste os filtros para visualizar os itens do estoque central.</p>
                </div>
            )}
        </div>
    );
};

export default InventoryViewV2;
