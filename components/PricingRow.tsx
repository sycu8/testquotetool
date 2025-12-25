import React from 'react';
import { PricingItem, YearlyConfig } from '../types';
import { Info } from 'lucide-react';
import { Tooltip } from './Tooltip';

interface PricingRowProps {
  item: PricingItem;
  quantities: {
    year1: YearlyConfig;
    year2: YearlyConfig;
    year3: YearlyConfig;
  };
  duration: number;
  discountRate: number;
  onChange: (year: 'year1' | 'year2' | 'year3', itemId: string, val: number) => void;
  formatCurrency: (val: number) => string;
}

export const PricingRow: React.FC<PricingRowProps> = ({ item, quantities, duration, discountRate, onChange, formatCurrency }) => {
  const getQty = (year: 'year1' | 'year2' | 'year3') => quantities[year][item.id] || 0;
  
  // Helper to determine if the input should be enabled based on parent base fee
  const isEnabled = (year: 'year1' | 'year2' | 'year3') => {
    if (!item.associatedBaseFeeId) return true;
    const parentQty = quantities[year][item.associatedBaseFeeId] || 0;
    return parentQty > 0;
  };

  const renderInput = (year: 'year1' | 'year2' | 'year3') => {
    const qty = getQty(year);
    const enabled = isEnabled(year);
    
    if (item.isBaseFee) {
      return (
        <div className="flex justify-center">
          <input 
            type="checkbox" 
            checked={qty > 0}
            onChange={(e) => onChange(year, item.id, e.target.checked ? 1 : 0)}
            className="w-5 h-5 text-orange-600 rounded border-gray-300 focus:ring-orange-500 cursor-pointer"
          />
        </div>
      );
    }

    return (
      <input 
        type="number" 
        min="0"
        value={qty}
        disabled={!enabled}
        onChange={(e) => onChange(year, item.id, parseInt(e.target.value) || 0)}
        className={`w-20 px-2 py-1 border rounded text-right focus:ring-2 focus:ring-orange-500 outline-none transition-colors
          ${enabled ? 'border-gray-300 bg-white' : 'border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed'}`}
      />
    );
  };

  const calculateCosts = (year: 'year1' | 'year2' | 'year3') => {
    // If it's a child item and parent is disabled, cost is 0 regardless of quantity state
    if (!isEnabled(year)) return { monthly: 0, annual: 0 };
    
    const qty = getQty(year);
    
    // Calculate raw list price
    const listMonthly = qty * item.unitPriceUSD;
    
    // Apply Discount
    const discountMultiplier = 1 - (discountRate / 100);
    const netMonthly = listMonthly * discountMultiplier;
    
    const annual = netMonthly * 12;
    return { monthly: netMonthly, annual };
  };

  const cost1 = calculateCosts('year1');
  const cost2 = calculateCosts('year2');
  const cost3 = calculateCosts('year3');

  // Indent if it's a child item
  const nameClass = item.associatedBaseFeeId ? "pl-8 text-sm" : "font-medium text-gray-700";

  return (
    <tr className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
      <td className="py-3 px-4">
        <div className="flex items-center gap-2">
          <span className={nameClass}>{item.name}</span>
          {item.description && (
             <Tooltip content={item.description}>
               <Info size={14} className="text-gray-400 cursor-help" />
             </Tooltip>
          )}
        </div>
        <div className={`text-xs text-gray-400 mt-0.5 ${item.associatedBaseFeeId ? "pl-8" : ""}`}>
          Unit: {item.unit}
        </div>
      </td>
      
      {/* Unit Price Column (List Price) */}
      <td className="py-3 px-4 text-right font-mono text-sm text-gray-600">
        {formatCurrency(item.unitPriceUSD)}
      </td>
      
      {/* Year 1 */}
      <td className="py-3 px-2 text-center">
        {renderInput('year1')}
      </td>
      <td className={`py-3 px-2 text-right font-mono text-sm ${isEnabled('year1') ? 'text-gray-500' : 'text-gray-200'}`}>
        {formatCurrency(cost1.monthly)}
      </td>
      <td className={`py-3 px-4 text-right font-mono text-sm font-medium ${isEnabled('year1') ? 'text-gray-800' : 'text-gray-300'}`}>
        {formatCurrency(cost1.annual)}
      </td>

      {/* Year 2 */}
      {duration >= 2 && (
        <>
          <td className="py-3 px-2 text-center">
            {renderInput('year2')}
          </td>
          <td className={`py-3 px-2 text-right font-mono text-sm ${isEnabled('year2') ? 'text-gray-500' : 'text-gray-200'}`}>
            {formatCurrency(cost2.monthly)}
          </td>
          <td className={`py-3 px-4 text-right font-mono text-sm font-medium ${isEnabled('year2') ? 'text-gray-800' : 'text-gray-300'}`}>
            {formatCurrency(cost2.annual)}
          </td>
        </>
      )}

      {/* Year 3 */}
      {duration >= 3 && (
        <>
          <td className="py-3 px-2 text-center">
            {renderInput('year3')}
          </td>
          <td className={`py-3 px-2 text-right font-mono text-sm ${isEnabled('year3') ? 'text-gray-500' : 'text-gray-200'}`}>
            {formatCurrency(cost3.monthly)}
          </td>
          <td className={`py-3 px-4 text-right font-mono text-sm font-medium ${isEnabled('year3') ? 'text-gray-800' : 'text-gray-300'}`}>
            {formatCurrency(cost3.annual)}
          </td>
        </>
      )}
    </tr>
  );
};
