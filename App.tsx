import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { PRICING_ITEMS, IMPLEMENTATION_FEE_VND } from './constants';
import { PricingCategory, AppState, EXCHANGE_RATE, QuotationData, SavedConfig } from './types';
import { PricingRow } from './components/PricingRow';
import { QuotationModal } from './components/QuotationModal';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer } from 'recharts';
import { Calculator, FileText, Check, Bot, Loader2, DollarSign, Percent, Sparkles, ChevronDown, ChevronUp, RefreshCw, Link as LinkIcon, FileSpreadsheet, CalendarDays, Lightbulb, Save, Trash2, RotateCcw, PlayCircle, X } from 'lucide-react';
import { generateProposalAnalysis, generateConfigurationFromPrompt, getRealtimeExchangeRate } from './services/geminiService';
import { exportToExcel, generateQuotationPDF, generateQuotationDOCX } from './services/exportService';

const App: React.FC = () => {
  const [currency, setCurrency] = useState<'USD' | 'VND'>('VND');
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  
  // AI Config Generation State
  const [requirementPrompt, setRequirementPrompt] = useState('');
  const [isGeneratingConfig, setIsGeneratingConfig] = useState(false);
  const [isConfigPanelOpen, setIsConfigPanelOpen] = useState(true);
  const [configExplanation, setConfigExplanation] = useState<string | null>(null);
  
  // Exchange Rate State
  const [isFetchingRate, setIsFetchingRate] = useState(false);
  const [rateSource, setRateSource] = useState<string | null>(null);

  // Modal State
  const [isQuotationModalOpen, setIsQuotationModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Save Config Modal State
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [saveConfigName, setSaveConfigName] = useState('');

  // Saved Configs
  const [savedConfigs, setSavedConfigs] = useState<SavedConfig[]>([]);

  // Initialize state with default values based on the CSV "Year 1" logic where applicable
  const [state, setState] = useState<AppState>({
    quantities: {
      year1: {
        waf_base: 1,
        primary_domain: 1,
        secondary_domain: 1,
        acm: 2,
        cust_ssl: 2,
        l7_traffic: 10,
        http_requests: 100,
        payload_inspection: 100,
        adv_ddos: 1,
        api_shield_base: 1,
        api_shield_req: 50,
        adv_rate_base: 1,
        adv_rate_req: 50,
        bot_mgmt_base: 1,
        bot_mgmt_req: 100,
        static_ip: 1,
        lb_endpoint: 38,
        lb_traffic: 10,
      },
      year2: {
        waf_base: 1,
        primary_domain: 2,
        secondary_domain: 2,
        acm: 200,
        cust_ssl: 10,
        l7_traffic: 50,
        http_requests: 500,
        payload_inspection: 10,
        adv_ddos: 1,
        api_shield_base: 1,
        api_shield_req: 100,
        adv_rate_base: 1,
        adv_rate_req: 100,
        bot_mgmt_base: 1,
        bot_mgmt_req: 500,
        static_ip: 1,
        lb_endpoint: 38,
        lb_traffic: 10,
      },
      year3: {
        waf_base: 1,
        primary_domain: 2,
        secondary_domain: 2,
        acm: 200,
        cust_ssl: 10,
        l7_traffic: 150,
        http_requests: 1500,
        payload_inspection: 10,
        adv_ddos: 1,
        api_shield_base: 1,
        api_shield_req: 300,
        adv_rate_base: 1,
        adv_rate_req: 300,
        bot_mgmt_base: 1,
        bot_mgmt_req: 1500,
        static_ip: 1,
        lb_endpoint: 38,
        lb_traffic: 10,
      },
    },
    duration: 3, // Default to 3 years
    includeImplementation: false,
    premiumSuccessRate: 0,
    discountRate: 0,
    exchangeRate: EXCHANGE_RATE,
  });

  // Auto-fetch exchange rate on mount and load saved configs
  useEffect(() => {
    handleRefreshRate();
    const stored = localStorage.getItem('savedConfigs');
    if (stored) {
      try {
        setSavedConfigs(JSON.parse(stored));
      } catch (e) {
        console.error("Failed to parse saved configs");
      }
    }
  }, []);

  const handleRefreshRate = async () => {
    setIsFetchingRate(true);
    setRateSource(null);
    try {
      const result = await getRealtimeExchangeRate();
      setState(prev => ({ ...prev, exchangeRate: result.rate }));
      setRateSource(result.source);
    } catch (error) {
      console.warn("Could not fetch realtime rate. Using fallback.", error);
    } finally {
      setIsFetchingRate(false);
    }
  };

  const handleQuantityChange = useCallback((year: 'year1' | 'year2' | 'year3', itemId: string, val: number) => {
    setState(prev => ({
      ...prev,
      quantities: {
        ...prev.quantities,
        [year]: {
          ...prev.quantities[year],
          [itemId]: val
        }
      }
    }));
  }, []);

  const calculateYearTotalUSD = useCallback((year: 'year1' | 'year2' | 'year3') => {
    let subtotal = 0;
    const discountMultiplier = 1 - (state.discountRate / 100);
    
    PRICING_ITEMS.forEach(item => {
      // Check if item depends on a base fee
      if (item.associatedBaseFeeId) {
        const baseFeeQty = state.quantities[year][item.associatedBaseFeeId] || 0;
        // If Base Fee is not enabled (0), do not include this item's cost
        if (baseFeeQty === 0) return;
      }

      const qty = state.quantities[year][item.id] || 0;
      const listCost = qty * item.unitPriceUSD * 12;
      
      // Add discounted line item cost to subtotal
      subtotal += listCost * discountMultiplier;
    });

    // Subtotal now represents the Net Subtotal (after discount)
    const netSubtotal = subtotal;
    
    // Add Premium Success (on net subtotal)
    const premiumSuccess = netSubtotal * state.premiumSuccessRate;
    
    // Implementation Fee (Year 1 only, not discounted usually)
    // Convert fixed VND fee to USD using current dynamic exchange rate
    let implementation = 0;
    if (year === 'year1' && state.includeImplementation) {
       implementation = IMPLEMENTATION_FEE_VND / state.exchangeRate;
    }

    return { 
      netSubtotal, 
      premiumSuccess, 
      implementation, 
      total: netSubtotal + premiumSuccess + implementation 
    };
  }, [state]);

  const year1 = calculateYearTotalUSD('year1');
  const year2 = calculateYearTotalUSD('year2');
  const year3 = calculateYearTotalUSD('year3');
  
  const grandTotalUSD = useMemo(() => {
    let total = year1.total;
    if (state.duration >= 2) total += year2.total;
    if (state.duration >= 3) total += year3.total;
    return total;
  }, [year1.total, year2.total, year3.total, state.duration]);

  const formatCurrency = (valUSD: number) => {
    if (currency === 'USD') {
      return valUSD.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
    }
    return (valUSD * state.exchangeRate).toLocaleString('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
  };

  const chartData = useMemo(() => {
    const data = [
      { name: 'Year 1', Subscriptions: year1.netSubtotal, Support: year1.premiumSuccess, Services: year1.implementation },
    ];
    if (state.duration >= 2) {
      data.push({ name: 'Year 2', Subscriptions: year2.netSubtotal, Support: year2.premiumSuccess, Services: 0 });
    }
    if (state.duration >= 3) {
      data.push({ name: 'Year 3', Subscriptions: year3.netSubtotal, Support: year3.premiumSuccess, Services: 0 });
    }
    return data;
  }, [year1, year2, year3, state.duration]);

  const handleGenerateAnalysis = async () => {
    setIsAnalyzing(true);
    setAnalysis(null);
    try {
      const result = await generateProposalAnalysis(state, PRICING_ITEMS, { 
        year1: year1.total, 
        year2: year2.total, 
        year3: year3.total, 
        total: grandTotalUSD 
      });
      setAnalysis(result);
    } catch (error) {
      setAnalysis("Error generating analysis. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleGenerateConfig = async (overridePrompt?: string) => {
    const promptToUse = overridePrompt || requirementPrompt;
    if (!promptToUse.trim()) return;
    
    setIsGeneratingConfig(true);
    setConfigExplanation(null);
    try {
      const config = await generateConfigurationFromPrompt(promptToUse, PRICING_ITEMS);
      setState(prev => ({
        ...prev,
        duration: config.duration,
        discountRate: config.discountRate,
        quantities: {
          year1: { ...prev.quantities.year1, ...config.quantities.year1 },
          year2: { ...prev.quantities.year2, ...config.quantities.year2 },
          year3: { ...prev.quantities.year3, ...config.quantities.year3 },
        }
      }));
      setConfigExplanation(config.explanation);
    } catch (error) {
      alert("Failed to generate configuration. Please try again.");
    } finally {
      setIsGeneratingConfig(false);
    }
  };

  const handleResetRequest = () => {
    setRequirementPrompt('');
    setConfigExplanation(null);
  };

  // Open the modal to ask for a name
  const openSaveModal = () => {
    const defaultName = `Config ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}`;
    setSaveConfigName(defaultName);
    setIsSaveModalOpen(true);
  };

  // Perform the actual save
  const performSaveConfig = () => {
    if (!saveConfigName.trim()) return;

    const newConfig: SavedConfig = {
      id: Date.now().toString(),
      name: saveConfigName,
      timestamp: Date.now(),
      state: state,
      prompt: requirementPrompt,
      explanation: configExplanation
    };
    
    const updated = [newConfig, ...savedConfigs];
    setSavedConfigs(updated);
    localStorage.setItem('savedConfigs', JSON.stringify(updated));
    
    setIsSaveModalOpen(false);
  };

  const handleLoadConfig = (config: SavedConfig) => {
    setState(config.state);
    setRequirementPrompt(config.prompt);
    setConfigExplanation(config.explanation);
    setIsConfigPanelOpen(true);
  };

  const handleDeleteConfig = (id: string) => {
    const updated = savedConfigs.filter(c => c.id !== id);
    setSavedConfigs(updated);
    localStorage.setItem('savedConfigs', JSON.stringify(updated));
  };

  const categories = Array.from(new Set(PRICING_ITEMS.map(i => i.category)));

  // Calculate COLSPANS for table structure
  const TABLE_COL_SPAN = 3 + (state.duration * 3);

  return (
    <div className="min-h-screen pb-12">
      {/* Watermark for Print */}
      <div className="print-watermark hidden">INTERNAL USE ONLY</div>

      {/* --- HEADER --- */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-30 shadow-sm print:hidden">
        <div className="w-full max-w-[1600px] mx-auto px-4 py-3 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="bg-orange-600 p-2 rounded-lg text-white">
              <Calculator size={24} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900 leading-tight">Cloudflare Enterprise Estimator</h1>
              <p className="text-xs text-gray-500">Official Pricing Calculator</p>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-200 no-print">
               <span className="text-xs font-semibold text-gray-500 uppercase">Exchange Rate</span>
               <div className="flex items-center gap-2">
                 <input 
                  type="number" 
                  value={state.exchangeRate}
                  onChange={(e) => setState({...state, exchangeRate: parseInt(e.target.value) || 0})}
                  className="w-20 bg-white border border-gray-300 rounded px-2 py-1 text-sm font-mono focus:ring-1 focus:ring-orange-500 outline-none"
                 />
                 <button 
                  onClick={handleRefreshRate}
                  disabled={isFetchingRate}
                  className="p-1 hover:bg-gray-200 rounded-full transition-colors text-gray-600"
                  title="Auto-fetch from Vietcombank"
                 >
                   <RefreshCw size={14} className={isFetchingRate ? "animate-spin" : ""} />
                 </button>
               </div>
               {rateSource && (
                 <a href={rateSource} target="_blank" rel="noreferrer" className="text-xs text-blue-600 flex items-center gap-1 hover:underline">
                   <LinkIcon size={10} /> Source
                 </a>
               )}
            </div>

            <div className="flex items-center bg-gray-100 rounded-lg p-1 border border-gray-200 no-print">
              <button 
                onClick={() => setCurrency('VND')}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${currency === 'VND' ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
              >
                VND
              </button>
              <button 
                onClick={() => setCurrency('USD')}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${currency === 'USD' ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
              >
                USD
              </button>
            </div>

            <button 
              onClick={() => setIsQuotationModalOpen(true)}
              className="flex items-center gap-2 bg-orange-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-orange-700 transition-colors shadow-sm no-print"
            >
              <FileText size={18} />
              Export Quotation
            </button>
            <button 
              onClick={() => exportToExcel(state, PRICING_ITEMS, IMPLEMENTATION_FEE_VND, currency)}
              className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-green-700 transition-colors shadow-sm no-print"
            >
              <FileSpreadsheet size={18} />
              Excel
            </button>
          </div>
        </div>
      </header>

      <div className="w-full max-w-[1600px] mx-auto px-4 py-6 space-y-6">
        
        {/* --- TOP STATS --- */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 flex flex-col justify-between">
            <div>
              <p className="text-sm font-medium text-gray-500 mb-1">Year 1 Total</p>
              <h3 className="text-2xl font-bold text-gray-900">{formatCurrency(year1.total)}</h3>
            </div>
            {state.includeImplementation && (
              <div className="mt-4 flex items-center text-xs font-medium text-green-600 bg-green-50 w-fit px-2 py-1 rounded">
                <Check size={12} className="mr-1" /> Includes Implementation
              </div>
            )}
          </div>
          
          {state.duration >= 2 ? (
            <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 flex flex-col justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500 mb-1">Year 2 Total</p>
                <h3 className="text-2xl font-bold text-gray-900">{formatCurrency(year2.total)}</h3>
              </div>
              <div className="mt-4 text-xs text-gray-400">Recurring Subscription</div>
            </div>
          ) : (
             <div className="bg-gray-50 p-5 rounded-xl border border-gray-100 flex flex-col justify-center items-center text-gray-400 opacity-60">
                <CalendarDays size={24} className="mb-2"/>
                <span className="text-sm">Year 2 Not Selected</span>
             </div>
          )}

          {state.duration >= 3 ? (
            <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 flex flex-col justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500 mb-1">Year 3 Total</p>
                <h3 className="text-2xl font-bold text-gray-900">{formatCurrency(year3.total)}</h3>
              </div>
              <div className="mt-4 text-xs text-gray-400">Recurring Subscription</div>
            </div>
          ) : (
            <div className="bg-gray-50 p-5 rounded-xl border border-gray-100 flex flex-col justify-center items-center text-gray-400 opacity-60">
              <CalendarDays size={24} className="mb-2"/>
              <span className="text-sm">Year 3 Not Selected</span>
            </div>
          )}

          <div className="bg-gradient-to-br from-orange-500 to-orange-600 p-5 rounded-xl shadow-md text-white flex flex-col justify-between relative overflow-hidden">
            <div className="relative z-10">
              <p className="text-orange-100 text-sm font-medium mb-1">Total Contract Value ({state.duration} Years)</p>
              <h3 className="text-3xl font-bold">{formatCurrency(grandTotalUSD)}</h3>
            </div>
            <div className="relative z-10 mt-4 text-xs text-orange-100 bg-white/20 w-fit px-2 py-1 rounded backdrop-blur-sm">
              Avg. Annual: {formatCurrency(grandTotalUSD / state.duration)}
            </div>
            <DollarSign className="absolute -bottom-4 -right-4 text-white opacity-10 w-32 h-32" />
          </div>
        </div>

        {/* --- AI INPUT SECTION --- */}
        <div className="bg-white rounded-xl shadow-sm border border-indigo-100 overflow-hidden no-print">
          <div 
            className="bg-indigo-50 px-6 py-3 border-b border-indigo-100 flex justify-between items-center cursor-pointer select-none"
            onClick={() => setIsConfigPanelOpen(!isConfigPanelOpen)}
          >
            <div className="flex items-center gap-2 text-indigo-900">
               <Sparkles size={18} className="text-indigo-600" />
               <span className="font-semibold text-sm">AI Configuration Assistant</span>
            </div>
            {isConfigPanelOpen ? <ChevronUp size={18} className="text-indigo-400"/> : <ChevronDown size={18} className="text-indigo-400"/>}
          </div>
          
          {isConfigPanelOpen && (
            <div className="p-6">
              <div className="flex gap-4 items-start">
                <textarea 
                  className="flex-1 border border-gray-200 rounded-lg p-3 text-sm focus:ring-2 focus:ring-indigo-500 outline-none resize-none bg-gray-50 focus:bg-white transition-colors"
                  rows={2}
                  placeholder="Describe your needs: e.g., 'E-commerce site with 5M monthly visitors...'"
                  value={requirementPrompt}
                  onChange={(e) => setRequirementPrompt(e.target.value)}
                />

                <button 
                  onClick={handleResetRequest}
                  className="bg-gray-100 text-gray-600 px-4 py-3 rounded-lg text-sm font-semibold hover:bg-gray-200 transition-colors flex items-center gap-2 h-full shadow-sm whitespace-nowrap"
                  title="New Request (Clear)"
                >
                   <RotateCcw size={18} />
                </button>

                <button 
                  onClick={() => handleGenerateConfig()}
                  disabled={isGeneratingConfig || !requirementPrompt.trim()}
                  className="bg-indigo-600 text-white px-5 py-3 rounded-lg text-sm font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-50 flex items-center gap-2 h-full whitespace-nowrap shadow-sm"
                >
                  {isGeneratingConfig ? <Loader2 className="animate-spin" size={18} /> : <Bot size={18} />}
                  Generate Config
                </button>
                
                <button
                  onClick={openSaveModal}
                  className="bg-green-600 text-white px-4 py-3 rounded-lg text-sm font-semibold hover:bg-green-700 transition-colors flex items-center gap-2 h-full shadow-sm"
                  title="Save Configuration"
                >
                  <Save size={18} />
                </button>
              </div>

              {/* AI Explanation / Insights */}
              {configExplanation && (
                <div className="mt-4 bg-indigo-50/50 border border-indigo-100 rounded-lg p-4 animate-fadeIn">
                  <div className="flex items-start gap-3">
                    <div className="bg-indigo-100 p-1.5 rounded-full mt-0.5">
                      <Lightbulb size={16} className="text-indigo-600" />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-indigo-900 mb-1">Configuration Insights</h4>
                      <p className="text-sm text-indigo-800 leading-relaxed">
                        {configExplanation}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Saved Configs List */}
              {savedConfigs.length > 0 && (
                <div className="mt-6 border-t border-gray-100 pt-4">
                  <h4 className="text-xs font-semibold text-gray-500 uppercase mb-3">Saved Configurations</h4>
                  <div className="flex flex-wrap gap-2">
                    {savedConfigs.map(config => (
                      <div key={config.id} className="flex items-center bg-gray-50 border border-gray-200 rounded-lg pl-3 pr-2 py-1.5 text-sm gap-2 hover:bg-white hover:shadow-sm transition-all group">
                         <span className="text-gray-700">{config.name}</span>
                         <div className="flex items-center gap-1 border-l border-gray-200 pl-2">
                           <button 
                             onClick={() => handleLoadConfig(config)}
                             className="p-1 hover:bg-indigo-50 text-indigo-600 rounded"
                             title="Load"
                           >
                             <PlayCircle size={14} />
                           </button>
                           <button 
                             onClick={() => handleDeleteConfig(config.id)}
                             className="p-1 hover:bg-red-50 text-red-500 rounded"
                             title="Delete"
                           >
                             <Trash2 size={14} />
                           </button>
                         </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>
          )}
        </div>

        {/* --- MIDDLE SECTION: CHART + ANALYSIS --- */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
           {/* CHART */}
           <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 h-[400px] flex flex-col">
              <h3 className="text-lg font-bold text-gray-800 mb-4">Investment Projection</h3>
              <div className="flex-1 w-full min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#6b7280', fontSize: 12}} dy={10} />
                    <YAxis 
                      hide={true} 
                    />
                    <RechartsTooltip 
                      formatter={(val: number) => formatCurrency(val)}
                      cursor={{fill: '#f9fafb'}}
                      contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}}
                    />
                    <Legend iconType="circle" wrapperStyle={{paddingTop: '20px'}} />
                    <Bar dataKey="Subscriptions" stackId="a" fill="#ea580c" radius={[0, 0, 4, 4]} barSize={50} />
                    <Bar dataKey="Support" stackId="a" fill="#3b82f6" barSize={50} />
                    <Bar dataKey="Services" stackId="a" fill="#22c55e" radius={[4, 4, 0, 0]} barSize={50} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
           </div>

           {/* ANALYSIS */}
           <div className="bg-white rounded-xl shadow-sm border border-gray-200 h-[400px] flex flex-col">
             <div className="p-4 border-b border-gray-100 bg-gray-50 rounded-t-xl flex justify-between items-center">
               <div className="flex items-center gap-2">
                 <Bot size={20} className="text-purple-600" />
                 <h3 className="font-bold text-gray-800">AI Proposal Analysis</h3>
               </div>
               <button 
                 onClick={handleGenerateAnalysis}
                 disabled={isAnalyzing}
                 className="text-xs bg-purple-100 text-purple-700 px-3 py-1.5 rounded-full font-medium hover:bg-purple-200 transition-colors flex items-center gap-1 no-print"
               >
                 {isAnalyzing ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                 {analysis ? 'Regenerate' : 'Generate Analysis'}
               </button>
             </div>
             <div className="p-6 overflow-y-auto flex-1 custom-scrollbar">
               {analysis ? (
                 <div className="prose prose-sm max-w-none text-gray-600">
                   <div dangerouslySetInnerHTML={{ __html: analysis.replace(/\n/g, '<br/>').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') }} />
                 </div>
               ) : (
                 <div className="h-full flex flex-col items-center justify-center text-gray-400 text-center px-8">
                   <div className="bg-gray-50 p-4 rounded-full mb-3">
                      <Bot size={32} className="text-gray-300" />
                   </div>
                   <p className="text-sm">Click "Generate Analysis" to get an AI-powered executive summary and value drivers for this proposal.</p>
                 </div>
               )}
             </div>
           </div>
        </div>

        {/* --- MAIN TABLE --- */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-gray-50">
            <h2 className="text-lg font-bold text-gray-900">Cost Configuration</h2>
            
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-gray-700">Duration:</span>
                <div className="relative">
                  <select 
                    value={state.duration}
                    onChange={(e) => setState({...state, duration: parseInt(e.target.value)})}
                    className="appearance-none bg-white border border-gray-300 rounded-lg pl-3 pr-8 py-1.5 text-sm font-semibold text-gray-700 focus:ring-2 focus:ring-orange-500 outline-none cursor-pointer"
                  >
                    <option value={1}>1 Year</option>
                    <option value={2}>2 Years</option>
                    <option value={3}>3 Years</option>
                  </select>
                  <ChevronDown size={14} className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-500 pointer-events-none" />
                </div>
              </div>

              <div className="h-6 w-px bg-gray-300 mx-2 hidden sm:block"></div>

              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-gray-700">Discount per Item:</span>
                <div className="relative">
                  <input 
                    type="number" 
                    min="0" 
                    max="100"
                    value={state.discountRate}
                    onChange={(e) => setState({...state, discountRate: Math.min(100, Math.max(0, Number(e.target.value)))})}
                    className="w-20 pl-2 pr-7 py-1.5 border border-gray-300 rounded-lg text-sm text-right focus:ring-2 focus:ring-orange-500 outline-none"
                  />
                  <Percent size={12} className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer select-none bg-white px-3 py-1.5 rounded-lg border border-gray-200 hover:border-gray-300 transition-colors">
                <input 
                  type="checkbox"
                  checked={state.includeImplementation}
                  onChange={(e) => setState(prev => ({ ...prev, includeImplementation: e.target.checked }))}
                  className="w-4 h-4 text-orange-600 rounded border-gray-300 focus:ring-orange-500"
                />
                <span className="text-sm text-gray-700">Implementation Fee</span>
              </label>
              
              <label className="flex items-center gap-2 cursor-pointer select-none bg-white px-3 py-1.5 rounded-lg border border-gray-200 hover:border-gray-300 transition-colors">
                <input 
                  type="checkbox"
                  checked={state.premiumSuccessRate > 0}
                  onChange={(e) => setState(prev => ({ ...prev, premiumSuccessRate: e.target.checked ? 0.2 : 0 }))}
                  className="w-4 h-4 text-orange-600 rounded border-gray-300 focus:ring-orange-500"
                />
                <span className="text-sm text-gray-700">Premium Success (20%)</span>
              </label>
            </div>
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-100 text-xs uppercase text-gray-500 border-b border-gray-200">
                  <th className="py-3 px-4 font-semibold w-[25%]">Description</th>
                  <th className="py-3 px-4 text-right font-semibold">Unit Price</th>
                  
                  {/* Year 1 Header */}
                  <th colSpan={3} className="py-3 px-2 text-center font-bold text-gray-700 border-l border-gray-200 bg-orange-50">
                    Year 1
                  </th>
                  
                  {/* Year 2 Header */}
                  {state.duration >= 2 && (
                    <th colSpan={3} className="py-3 px-2 text-center font-bold text-gray-700 border-l border-gray-200">
                      Year 2
                    </th>
                  )}
                  
                  {/* Year 3 Header */}
                  {state.duration >= 3 && (
                    <th colSpan={3} className="py-3 px-2 text-center font-bold text-gray-700 border-l border-gray-200">
                      Year 3
                    </th>
                  )}
                </tr>
                <tr className="bg-gray-50 text-xs text-gray-400 border-b border-gray-200">
                  <th className="py-1 px-4"></th>
                  <th className="py-1 px-4"></th>
                  
                  {/* Y1 Sub-headers */}
                  <th className="py-1 px-2 text-center border-l border-gray-200">Qty</th>
                  <th className="py-1 px-2 text-right">Monthly (Net)</th>
                  <th className="py-1 px-4 text-right">Annual (Net)</th>

                  {/* Y2 Sub-headers */}
                  {state.duration >= 2 && (
                    <>
                      <th className="py-1 px-2 text-center border-l border-gray-200">Qty</th>
                      <th className="py-1 px-2 text-right">Monthly (Net)</th>
                      <th className="py-1 px-4 text-right">Annual (Net)</th>
                    </>
                  )}

                  {/* Y3 Sub-headers */}
                  {state.duration >= 3 && (
                    <>
                      <th className="py-1 px-2 text-center border-l border-gray-200">Qty</th>
                      <th className="py-1 px-2 text-right">Monthly (Net)</th>
                      <th className="py-1 px-4 text-right">Annual (Net)</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="text-sm divide-y divide-gray-100">
                {categories.map(cat => (
                  <React.Fragment key={cat}>
                    <tr className="bg-gray-50/50">
                      <td colSpan={TABLE_COL_SPAN} className="py-2 px-4 font-bold text-xs text-gray-500 uppercase tracking-wider">
                        {cat}
                      </td>
                    </tr>
                    {PRICING_ITEMS.filter(i => i.category === cat).map(item => (
                      <PricingRow 
                        key={item.id} 
                        item={item} 
                        quantities={state.quantities}
                        duration={state.duration}
                        discountRate={state.discountRate}
                        onChange={handleQuantityChange}
                        formatCurrency={formatCurrency}
                      />
                    ))}
                  </React.Fragment>
                ))}

                {/* --- FOOTER: DISCOUNT ROW REMOVED (Discount applied per row) --- */}

                {/* --- FOOTER: PREMIUM SUCCESS --- */}
                {state.premiumSuccessRate > 0 && (
                  <tr className="bg-blue-50 font-medium text-blue-700">
                    <td colSpan={2} className="py-3 px-4 text-right">Premium Success (20%)</td>
                    
                    <td colSpan={2} className="border-l border-blue-100"></td>
                    <td className="py-3 px-4 text-right">{formatCurrency(year1.premiumSuccess)}</td>

                    {state.duration >= 2 && (
                      <>
                        <td colSpan={2} className="border-l border-blue-100"></td>
                        <td className="py-3 px-4 text-right">{formatCurrency(year2.premiumSuccess)}</td>
                      </>
                    )}

                    {state.duration >= 3 && (
                      <>
                        <td colSpan={2} className="border-l border-blue-100"></td>
                        <td className="py-3 px-4 text-right">{formatCurrency(year3.premiumSuccess)}</td>
                      </>
                    )}
                  </tr>
                )}

                {/* --- FOOTER: IMPLEMENTATION --- */}
                {state.includeImplementation && (
                   <tr className="bg-green-50 font-medium text-green-700">
                     <td colSpan={2} className="py-3 px-4 text-right">Implementation Service</td>
                     
                     <td colSpan={2} className="border-l border-green-100 text-center text-xs text-green-600">One-time</td>
                     <td className="py-3 px-4 text-right">{formatCurrency(year1.implementation)}</td>

                     {state.duration >= 2 && (
                        <td colSpan={3} className="border-l border-green-100 text-center text-gray-400">-</td>
                     )}
                     
                     {state.duration >= 3 && (
                        <td colSpan={3} className="border-l border-green-100 text-center text-gray-400">-</td>
                     )}
                   </tr>
                )}

                {/* --- FOOTER: MONTHLY TOTAL (MRR) --- */}
                <tr className="bg-gray-100 font-bold text-gray-700 border-t-2 border-gray-300">
                  <td colSpan={2} className="py-4 px-4 text-right text-sm">MONTHLY TOTAL (Est.)</td>
                  
                  <td colSpan={3} className="py-4 px-4 text-right text-sm border-l border-gray-300">
                    {formatCurrency((year1.netSubtotal + year1.premiumSuccess) / 12)}
                  </td>

                  {state.duration >= 2 && (
                    <td colSpan={3} className="py-4 px-4 text-right text-sm border-l border-gray-300">
                      {formatCurrency((year2.netSubtotal + year2.premiumSuccess) / 12)}
                    </td>
                  )}

                  {state.duration >= 3 && (
                    <td colSpan={3} className="py-4 px-4 text-right text-sm border-l border-gray-300">
                      {formatCurrency((year3.netSubtotal + year3.premiumSuccess) / 12)}
                    </td>
                  )}
                </tr>

                {/* --- FOOTER: ANNUAL TOTAL --- */}
                <tr className="bg-gray-100 font-bold text-gray-900 border-t border-gray-200">
                  <td colSpan={2} className="py-4 px-4 text-right text-base">ANNUAL TOTAL</td>
                  
                  <td colSpan={3} className="py-4 px-4 text-right text-base border-l border-gray-300">
                    {formatCurrency(year1.total)}
                  </td>

                  {state.duration >= 2 && (
                    <td colSpan={3} className="py-4 px-4 text-right text-base border-l border-gray-300">
                      {formatCurrency(year2.total)}
                    </td>
                  )}

                  {state.duration >= 3 && (
                    <td colSpan={3} className="py-4 px-4 text-right text-base border-l border-gray-300">
                      {formatCurrency(year3.total)}
                    </td>
                  )}
                </tr>
              </tbody>
            </table>
          </div>
        </div>

      </div>

      <QuotationModal 
        isOpen={isQuotationModalOpen} 
        onClose={() => setIsQuotationModalOpen(false)}
        onExport={async (data, format) => {
          setIsExporting(true);
          try {
            if (format === 'pdf') {
              await generateQuotationPDF(data, state, PRICING_ITEMS, IMPLEMENTATION_FEE_VND, currency);
            } else {
              generateQuotationDOCX(data, state, PRICING_ITEMS, IMPLEMENTATION_FEE_VND, currency);
            }
          } catch (e) {
            console.error("Export failed", e);
            alert("Export failed. Please try again.");
          } finally {
            setIsExporting(false);
            setIsQuotationModalOpen(false);
          }
        }}
      />
      
      {/* Save Configuration Modal */}
      {isSaveModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
           <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
              <div className="bg-indigo-600 px-6 py-4 flex justify-between items-center text-white">
                <h2 className="text-lg font-bold flex items-center gap-2">
                   <Save size={20} /> Save Configuration
                </h2>
                <button onClick={() => setIsSaveModalOpen(false)} className="hover:bg-indigo-700 p-1 rounded-full transition-colors">
                   <X size={20} />
                </button>
              </div>
              <div className="p-6">
                 <label className="block text-sm font-medium text-gray-700 mb-2">Configuration Name</label>
                 <input 
                    type="text" 
                    value={saveConfigName}
                    onChange={(e) => setSaveConfigName(e.target.value)}
                    placeholder="e.g. E-commerce Production v1"
                    className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-indigo-500 outline-none"
                    autoFocus
                    onKeyDown={(e) => {
                       if (e.key === 'Enter') performSaveConfig();
                    }}
                 />
                 <p className="text-xs text-gray-500 mt-2">
                   This will save the current pricing, duration, and settings to your browser's local storage.
                 </p>
              </div>
              <div className="bg-gray-50 px-6 py-4 flex justify-end gap-3 border-t border-gray-100">
                 <button 
                   onClick={() => setIsSaveModalOpen(false)}
                   className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800"
                 >
                   Cancel
                 </button>
                 <button 
                   onClick={performSaveConfig}
                   disabled={!saveConfigName.trim()}
                   className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
                 >
                   Save
                 </button>
              </div>
           </div>
        </div>
      )}

      {/* Loading Overlay for Export */}
      {isExporting && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center">
           <div className="bg-white p-6 rounded-xl shadow-xl flex flex-col items-center">
             <Loader2 size={32} className="animate-spin text-orange-600 mb-3" />
             <p className="text-gray-700 font-medium">Generating Document...</p>
             <p className="text-xs text-gray-500 mt-1">Downloading fonts and rendering...</p>
           </div>
        </div>
      )}
    </div>
  );
};

export default App;