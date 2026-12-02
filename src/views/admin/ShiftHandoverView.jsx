import { ClipboardCheck } from 'lucide-react';
import { AdminDashboard } from './AdminDashboard';

export const ShiftHandoverView = ({ inventory, requests }) => {
    return (
        <div className="space-y-8 animate-fade-in pb-10 max-w-6xl mx-auto w-full">
            <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2 px-4 md:px-0">
                <ClipboardCheck className="text-blue-600" /> Gestão do Plantão
            </h2>

            <AdminDashboard inventory={inventory} requests={requests} hideMetrics={true} />
        </div>
    );
};

export default ShiftHandoverView;
