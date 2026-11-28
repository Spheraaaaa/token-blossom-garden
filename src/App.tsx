
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Header } from "./components/Header";
import Index from "./pages/Index";
import Marketplace from "./pages/Marketplace";
import Collections from "./pages/Collections";
import CollectionDetail from "./pages/CollectionDetail";
import CollectionItem from "./pages/CollectionItem";
import NFTDetail from "./pages/NFTDetail";
import HelpCenter from "./pages/HelpCenter";
import Profile from "./pages/Profile";
import CreateNFT from "./pages/CreateNFT";
import Partners from "./pages/Partners";
import Blog from "./pages/Blog";
import BlogPost from "./pages/BlogPost";
import SellNFTMarketplace from "./pages/SellNFTMarketplace";
import SellNFTConfirmation from "./pages/SellNFTConfirmation";
import SellNFTPrice from "./pages/SellNFTPrice";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Deposit from "./pages/Deposit";
import Withdraw from "./pages/Withdraw";
import { StatusBar } from "./components/StatusBar";
import TermsOfService from "./pages/TermsOfService";
import PrivacyPolicy from "./pages/PrivacyPolicy";

const queryClient = new QueryClient();

const App = () => (
  <BrowserRouter>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <div className="min-h-screen flex flex-col">
          <Toaster />
          <Header />
          <main className="flex-grow">
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/marketplace" element={<Marketplace />} />
              <Route path="/collections" element={<Collections />} />
              <Route path="/collections/:slug" element={<CollectionDetail />} />
              <Route path="/collections/:slug/:identifier" element={<CollectionItem />} />
              <Route path="/nft/:id" element={<NFTDetail />} />
              <Route path="/help" element={<HelpCenter />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/create-nft" element={<CreateNFT />} />
              <Route path="/partners" element={<Partners />} />
              <Route path="/blog" element={<Blog />} />
              <Route path="/blog/:id" element={<BlogPost />} />
              <Route path="/sell-nft/:id" element={<SellNFTMarketplace />} />
              <Route path="/sell-nft/:id/confirm" element={<SellNFTConfirmation />} />
              <Route path="/sell-nft/:id/price" element={<SellNFTPrice />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/deposit" element={<Deposit />} />
              <Route path="/withdraw" element={<Withdraw />} />
              <Route path="/terms" element={<TermsOfService />} />
              <Route path="/privacy" element={<PrivacyPolicy />} />
            </Routes>
          </main>
          <StatusBar />
        </div>
      </TooltipProvider>
    </QueryClientProvider>
  </BrowserRouter>
);

export default App;
