import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { ConfirmHost } from "@/components/ui/confirm-dialog";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserRouter, RouterProvider, Outlet, Navigate } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { LocalePackProvider } from "@/providers/LocalePackProvider";
import { UiTextProvider } from "@/lib/ui-text";
import { DateFnsLocaleSync } from "@/components/DateFnsLocaleSync";
import { lazy, Suspense } from "react";
import { Loader2 } from "lucide-react";
import { AuthProvider } from "@/hooks/useAuth";
import { BrandingProvider } from "@/providers/BrandingProvider";
import { SiteThemeProvider } from "@/providers/SiteThemeProvider";
import { CartProvider } from "@/contexts/CartContext";
import { CartSidebar } from "@/components/public/CartSidebar";
import { PublicModuleGate } from '@/components/public/PublicModuleGate';

const AuthPage = lazy(() => import("./pages/AuthPage"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const PagesListPage = lazy(() => import("./pages/admin/PagesListPage"));
const TrashPage = lazy(() => import("./pages/admin/TrashPage"));
const NewPagePage = lazy(() => import("./pages/admin/NewPagePage"));
const PageEditorPage = lazy(() => import("./pages/admin/PageEditorPage"));
const UsersPage = lazy(() => import("./pages/admin/UsersPage"));
const LoginActivityPage = lazy(() => import("./pages/admin/LoginActivityPage"));

const RolePermissionsPage = lazy(() => import("./pages/admin/RolePermissionsPage"));
const MediaLibraryPage = lazy(() => import("./pages/admin/MediaLibraryPage"));
const SiteSettingsPage = lazy(() => import("./pages/admin/SiteSettingsPage"));
const BrandingSettingsPage = lazy(() => import("./pages/admin/BrandingSettingsPage"));

const ChatSettingsPage = lazy(() => import("./pages/admin/ChatSettingsPage"));
const WorkspaceChatPage = lazy(() => import("./pages/admin/WorkspaceChatPage"));
const ContentApiPage = lazy(() => import("./pages/admin/ContentApiPage"));
const DeveloperPage = lazy(() => import("./pages/admin/DeveloperPage"));
const ProcessCoveragePage = lazy(() => import("./pages/admin/ProcessCoveragePage"));
const AiUsagePage = lazy(() => import("./pages/admin/AiUsagePage"));
const ContentCampaignsPage = lazy(() => import("./pages/admin/ContentCampaignsPage"));



const FormSubmissionsPage = lazy(() => import("./pages/admin/FormSubmissionsPage"));
const NewsletterPage = lazy(() => import("./pages/admin/NewsletterPage"));
const EmailPage = lazy(() => import("./pages/admin/EmailPage"));
const FlowBoxPage = lazy(() => import("./pages/admin/FlowBoxPage"));
const BlogPage = lazy(() => import("./pages/admin/BlogPage"));
const BlogPostEditorPage = lazy(() => import("./pages/admin/BlogPostEditorPage"));
const ModulesPage = lazy(() => import("./pages/admin/ModulesPage"));
const AutomationsPage = lazy(() => import("./pages/admin/AutomationsPage"));
const VisitorIntelligencePage = lazy(() => import("./pages/admin/VisitorIntelligencePage"));
const WebhooksPage = lazy(() => import("./pages/admin/WebhooksPage"));
const LeadsPage = lazy(() => import("./pages/admin/LeadsPage"));
const LeadDetailPage = lazy(() => import("./pages/admin/LeadDetailPage"));
const DealsPage = lazy(() => import("./pages/admin/DealsPage"));
const DealDetailPage = lazy(() => import("./pages/admin/DealDetailPage"));
const CompaniesPage = lazy(() => import("./pages/admin/CompaniesPage"));
const CompanyDetailPage = lazy(() => import("./pages/admin/CompanyDetailPage"));
const ProductsPage = lazy(() => import("./pages/admin/ProductsPage"));
const OrdersPage = lazy(() => import("./pages/admin/OrdersPage"));
const CustomersPage = lazy(() => import("./pages/admin/CustomersPage"));
const InventoryPage = lazy(() => import("./pages/admin/InventoryPage"));
const VendorsPage = lazy(() => import("./pages/admin/VendorsPage"));
const PurchaseOrdersPage = lazy(() => import("./pages/admin/PurchaseOrdersPage"));
const ManufacturingPage = lazy(() => import("./pages/admin/ManufacturingPage"));
const SlaMonitorPage = lazy(() => import("./pages/admin/SlaMonitorPage"));
const KnowledgeBaseAdminPage = lazy(() => import("./pages/admin/KnowledgeBasePage"));
const KnowledgeGapsPage = lazy(() => import("./pages/admin/KnowledgeGapsPage"));
const AnalyticsDashboardPage = lazy(() => import("./pages/admin/AnalyticsDashboardPage"));
const BookingsPage = lazy(() => import("./pages/admin/BookingsPage"));
const ProfilePage = lazy(() => import("./pages/admin/ProfilePage"));
const KbArticleEditorPage = lazy(() => import("./pages/admin/KbArticleEditorPage"));
const IntegrationsStatusPage = lazy(() => import("./pages/admin/IntegrationsStatusPage"));
const CopilotPage = lazy(() => import("./pages/admin/CopilotPage"));
const FlowChatPage = lazy(() => import("./pages/admin/FlowChatPage"));
const FlowChatSessionsPage = lazy(() => import("./pages/admin/FlowChatSessionsPage"));
const FlowworkSessionsPage = lazy(() => import("./pages/admin/FlowworkSessionsPage"));


const LiveSupportRedirect = lazy(() => import("./pages/admin/LiveSupportRedirect"));

const TemplateLivePreviewPage = lazy(() => import("./pages/admin/TemplateLivePreviewPage"));
const DocsAdminPage = lazy(() => import("./pages/admin/DocsAdminPage"));
const Customer360Page = lazy(() => import("./pages/admin/Customer360Page"));
const SurveysPage = lazy(() => import("./pages/admin/SurveysPage"));
const PublicSurveyPage = lazy(() => import("./pages/PublicSurveyPage"));
const PublicMeetingPollPage = lazy(() => import("./pages/PublicMeetingPollPage"));
const FieldServicePage = lazy(() => import("./pages/admin/FieldServicePage"));
const POSPage = lazy(() => import("./pages/admin/POSPage"));
const PosAuditPage = lazy(() => import("./pages/admin/PosAuditPage"));
const VoicePage = lazy(() => import("./pages/admin/VoicePage"));

const PreviewPage = lazy(() => import("./pages/PreviewPage"));
import PublicPage from "./pages/PublicPage";
const BlogArchivePage = lazy(() => import("./pages/BlogArchivePage"));
const FeedbackBoardPage = lazy(() => import("./pages/FeedbackBoardPage"));
const FeedbackPostPage = lazy(() => import("./pages/FeedbackPostPage"));
const JobsPage = lazy(() => import("./pages/JobsPage"));
const JobDetailPage = lazy(() => import("./pages/JobDetailPage"));
const InterviewBookingPage = lazy(() => import("./pages/InterviewBookingPage"));
const BlogPostPage = lazy(() => import("./pages/BlogPostPage"));
const KbArticlePage = lazy(() => import("./pages/KbArticlePage"));
const KbLandingPage = lazy(() => import("./pages/KbLandingPage"));
const BlogCategoryPage = lazy(() => import("./pages/BlogCategoryPage"));
const BlogTagPage = lazy(() => import("./pages/BlogTagPage"));
const BlogAuthorPage = lazy(() => import("./pages/BlogAuthorPage"));
const ChatPage = lazy(() => import("./pages/ChatPage"));
const DocsLandingPage = lazy(() => import("./pages/DocsLandingPage"));
const DocsCategoryPage = lazy(() => import("./pages/DocsCategoryPage"));
const DocsArticlePage = lazy(() => import("./pages/DocsArticlePage"));
const NewsletterManagePage = lazy(() => import("./pages/NewsletterManagePage"));
const NewsletterConfirmedPage = lazy(() => import("./pages/NewsletterConfirmedPage"));
import NotFound, { RouteErrorPage } from "./pages/NotFound";
const CheckoutPage = lazy(() => import("./pages/CheckoutPage"));
const CheckoutSuccessPage = lazy(() => import("./pages/CheckoutSuccessPage"));
const OrderTrackingPage = lazy(() => import("./pages/OrderTrackingPage"));
const PricingPage = lazy(() => import("./pages/PricingPage"));
const ShopPage = lazy(() => import("./pages/ShopPage"));
const ProductDetailPage = lazy(() => import("./pages/ProductDetailPage"));
const CartPage = lazy(() => import("./pages/CartPage"));
const CustomerAuthPage = lazy(() => import("./pages/account/CustomerAuthPage"));
const ActivateAccountPage = lazy(() => import("./pages/account/ActivateAccountPage"));
const AccountLayout = lazy(() => import("./pages/account/AccountLayout"));
const CustomerOrdersPage = lazy(() => import("./pages/account/OrdersPage"));
const AccountOverviewPage = lazy(() => import("./pages/account/AccountOverviewPage"));
const MyInvoicesPage = lazy(() => import("./pages/account/MyInvoicesPage"));
const MyAgreementsPage = lazy(() => import("./pages/account/MyAgreementsPage"));
const MyBookingsPage = lazy(() => import("./pages/account/MyBookingsPage"));
const AccountAssistantPage = lazy(() => import("./pages/account/AccountAssistantPage"));
const AddressesPage = lazy(() => import("./pages/account/AddressesPage"));
const WishlistPage = lazy(() => import("./pages/account/WishlistPage"));
const CustomerProfilePage = lazy(() => import("./pages/account/ProfilePage"));
const LeavePage = lazy(() => import("./pages/account/LeavePage"));
const MyExpensesPage = lazy(() => import("./pages/account/MyExpensesPage"));
const TeamPage = lazy(() => import("./pages/account/TeamPage"));
const PerformancePage = lazy(() => import("./pages/account/PerformancePage"));
const AttendancePage = lazy(() => import("./pages/account/AttendancePage"));
const MySkillsPage = lazy(() => import("./pages/account/MySkillsPage"));
const MyContractsPage = lazy(() => import("./pages/account/MyContractsPage"));
const MyServicesPage = lazy(() => import("./pages/account/MyServicesPage"));
const MyQuotesPage = lazy(() => import("./pages/account/MyQuotesPage"));
const MyPayslipsPage = lazy(() => import("./pages/account/MyPayslipsPage"));
const MyTicketsPage = lazy(() => import("./pages/account/MyTicketsPage"));
const MyAgentsPage = lazy(() => import("./pages/account/MyAgentsPage"));
const MigrationAuditPage = lazy(() => import("./pages/admin/MigrationAuditPage"));
const SystemHubPage = lazy(() => import("./pages/admin/SystemHubPage"));
const WebinarsPage = lazy(() => import("./pages/admin/WebinarsPage"));
const WebmeetPage = lazy(() => import("./pages/admin/WebmeetPage"));
const MeetRoomPage = lazy(() => import("./pages/MeetRoomPage"));
const SalesIntelligencePage = lazy(() => import("./pages/admin/SalesIntelligencePage"));
const ConsultantProfilesPage = lazy(() => import("./pages/admin/ConsultantProfilesPage"));
const AgentsPage = lazy(() => import("./pages/admin/AgentsPage"));

const WikiPage = lazy(() => import("./pages/admin/WikiPage"));
const RiverPage = lazy(() => import("./pages/admin/RiverPage"));
const FlowtablePage = lazy(() => import("./pages/admin/FlowtablePage"));
const SkillsCatalogPage = lazy(() => import("./pages/admin/SkillsCatalogPage"));
const CompanyInsightsPage = lazy(() => import("./pages/admin/CompanyInsightsPage"));
const AutonomyTestSuitePage = lazy(() => import("./pages/admin/AutonomyTestSuitePage"));
const PlatformTestsPage = lazy(() => import("./pages/admin/PlatformTestsPage"));
const GrowthDashboardPage = lazy(() => import("./pages/admin/GrowthDashboardPage"));
const AttributionReportPage = lazy(() => import("./pages/admin/AttributionReportPage"));
const SocialPostsPage = lazy(() => import("./pages/admin/SocialPostsPage"));

const TicketsPage = lazy(() => import("./pages/admin/TicketsPage"));
const TicketDetailPage = lazy(() => import("./pages/admin/TicketDetailPage"));
const OrderDetailPage = lazy(() => import("./pages/admin/OrderDetailPage"));
const BookingDetailPage = lazy(() => import("./pages/admin/BookingDetailPage"));
const ServiceDetailPage = lazy(() => import("./pages/admin/ServiceDetailPage"));
const ProductRecordPage = lazy(() => import("./pages/admin/ProductRecordPage"));
const ServiceOrderDetailPage = lazy(() => import("./pages/admin/ServiceOrderDetailPage"));
const FeedbackPage = lazy(() => import("./pages/admin/FeedbackPage"));
const ReportsPage = lazy(() => import("./pages/admin/ReportsPage"));
const ReportFullPage = lazy(() => import("./pages/admin/ReportFullPage"));
const WikiFilePage = lazy(() => import("./pages/admin/WikiFilePage"));
const InvoicesPage = lazy(() => import("./pages/admin/InvoicesPage"));
const InvoiceDetailPage = lazy(() => import("./pages/admin/InvoiceDetailPage"));
const QuotesPage = lazy(() => import("./pages/admin/QuotesPage"));
const QuoteDetailPage = lazy(() => import("./pages/admin/QuoteDetailPage"));
const QuoteTemplatesPage = lazy(() => import("./pages/admin/QuoteTemplatesPage"));
const PublicQuotePage = lazy(() => import("./pages/PublicQuotePage"));
const SignatureCertificatePage = lazy(() => import("./pages/SignatureCertificatePage"));
const PublicInvoicePage = lazy(() => import("./pages/PublicInvoicePage"));
const PublicDocumentSignPage = lazy(() => import("./pages/PublicDocumentSignPage"));
const PublicDocumentRoomPage = lazy(() => import("./pages/PublicDocumentRoomPage"));
const DocumentRoomsPage = lazy(() => import("./pages/admin/DocumentRoomsPage"));
const AccountingPage = lazy(() => import("./pages/admin/AccountingPage"));
const CurrenciesPage = lazy(() => import("./pages/admin/CurrenciesPage"));
const FixedAssetsPage = lazy(() => import("./pages/admin/FixedAssetsPage"));
const PayrollPage = lazy(() => import("./pages/admin/PayrollPage"));
const LocalePacksPage = lazy(() => import("./pages/admin/LocalePacksPage"));
const ExpensesPage = lazy(() => import("./pages/admin/ExpensesPage"));
const HandbookPage = lazy(() => import("./pages/admin/HandbookPage"));
const TimesheetsPage = lazy(() => import("./pages/admin/TimesheetsPage"));
const ContractsPage = lazy(() => import("./pages/admin/ContractsPage"));
const ContractEditorPage = lazy(() => import("./pages/admin/ContractEditorPage"));
const ContractTemplatesPage = lazy(() => import("./pages/admin/ContractTemplatesPage"));
const PublicContractPage = lazy(() => import("./pages/PublicContractPage"));
const PublicBookingPage = lazy(() => import("./pages/PublicBookingPage"));
const HRPage = lazy(() => import("./pages/admin/HRPage"));
const RecruitmentPage = lazy(() => import("./pages/admin/RecruitmentPage"));
const CandidatePage = lazy(() => import("./pages/admin/CandidatePage"));
const JobAdminPage = lazy(() => import("./pages/admin/JobAdminPage"));
const DocumentsPage = lazy(() => import("./pages/admin/DocumentsPage"));
const DocumentDetailPage = lazy(() => import("./pages/admin/DocumentDetailPage"));
const ProjectsPage = lazy(() => import("./pages/admin/ProjectsPage"));
const ProjectDetailPage = lazy(() => import("./pages/admin/ProjectDetailPage"));
const CalendarPage = lazy(() => import("./pages/admin/CalendarPage"));
const SubscriptionsPage = lazy(() => import("./pages/admin/SubscriptionsPage"));
const DunningPage = lazy(() => import("./pages/admin/DunningPage"));
const ApprovalsPage = lazy(() => import("./pages/admin/ApprovalsPage"));
const ReconciliationPage = lazy(() => import("./pages/admin/ReconciliationPage"));
const ActivitiesPage = lazy(() => import("./pages/admin/ActivitiesPage"));
const PricelistsPage = lazy(() => import("./pages/admin/PricelistsPage"));
const ReturnsPage = lazy(() => import("./pages/admin/ReturnsPage"));
const ReturnDetailPage = lazy(() => import("./pages/admin/ReturnDetailPage"));
const ShippingPage = lazy(() => import("./pages/admin/ShippingPage"));
const MaintenancePage = lazy(() => import("./pages/admin/MaintenancePage"));

const PipelineStagesPage = lazy(() => import("./pages/admin/PipelineStagesPage"));
const UnitsOfMeasurePage = lazy(() => import("./pages/admin/UnitsOfMeasurePage"));


const TemplateGalleryPage = lazy(() => import("./pages/admin/TemplateGalleryPage"));

/**
 * TanStack Query's own defaults are tuned for a page that mounts a handful of
 * queries. FlowWink has 151 query hooks, and with `staleTime: 0` every one of
 * them is stale the moment it resolves — so returning to the tab refetches the
 * whole admin surface. 30 seconds is short enough that FlowPilot's autonomous
 * writes still surface on the next focus, and long enough that switching
 * between two admin pages does not re-run their queries.
 *
 * This is a floor, not a ceiling: the 54 hooks that already declare their own
 * staleTime keep it. Mutations invalidate explicitly (`qc.invalidateQueries`)
 * throughout, so freshness after a write never depended on staleTime anyway.
 *
 * `retry: 1` because three retries with exponential backoff hides a genuine
 * failure for ~7 seconds behind a spinner — in an operator console, being told
 * quickly beats being told completely.
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

const withPageFallback = (element: JSX.Element) => (
  <Suspense
    fallback={
      <div className="flex h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    }
  >
    {element}
  </Suspense>
);


// Layout that renders CartSidebar inside router context. PublicModuleGate:
// a public route of a module that is off answers 404 (public-route-modules.ts).
function AppLayout() {
  return (
    <>
      <CartSidebar />
      <Suspense
        fallback={
          <div className="flex h-screen items-center justify-center bg-background">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        }
      >
        <PublicModuleGate>
          <Outlet />
        </PublicModuleGate>
      </Suspense>
    </>
  );
}

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    errorElement: <RouteErrorPage />,
    children: [

      { path: "/", element: <PublicPage /> },
      { path: "/auth", element: <AuthPage /> },
      { path: "/chat", element: <ChatPage /> },
      { path: "/newsletter/manage", element: <NewsletterManagePage /> },
      { path: "/newsletter/confirmed", element: <NewsletterConfirmedPage /> },
      { path: "/priser", element: <PricingPage /> },
      { path: "/shop", element: <ShopPage /> },
      { path: "/shop/:id", element: <ProductDetailPage /> },
      // The shop in another declared language (page-translations.md §10):
      // /sv/shop, /sv/shop/<id>. A product has no slug, so its id is its
      // address in every language; the text comes from its overlay.
      { path: "/:lang/shop", element: <ShopPage /> },
      { path: "/:lang/shop/:id", element: <ProductDetailPage /> },
      { path: "/cart", element: <CartPage /> },
      { path: "/account/login", element: <CustomerAuthPage /> },
      { path: "/account/activate", element: <ActivateAccountPage /> },
      {
        path: "/account",
        element: <AccountLayout />,
        children: [
          { index: true, element: <AccountOverviewPage /> },
          { path: "orders", element: <CustomerOrdersPage /> },
          { path: "invoices", element: <MyInvoicesPage /> },
          { path: "agreements", element: <MyAgreementsPage /> },
          { path: "bookings", element: <MyBookingsPage /> },
          { path: "assistant", element: <AccountAssistantPage /> },
          { path: "addresses", element: <AddressesPage /> },
          { path: "wishlist", element: <WishlistPage /> },
          { path: "profile", element: <CustomerProfilePage /> },
          { path: "leave", element: <LeavePage /> },
          { path: "expenses", element: <MyExpensesPage /> },
          { path: "team", element: <TeamPage /> },
          { path: "performance", element: <PerformancePage /> },
          { path: "attendance", element: <AttendancePage /> },
          { path: "skills", element: <MySkillsPage /> },
          { path: "contracts", element: <MyContractsPage /> },
          { path: "services", element: <MyServicesPage /> },
          { path: "quotes", element: <MyQuotesPage /> },
          { path: "payslips", element: <MyPayslipsPage /> },
          { path: "support", element: <MyTicketsPage /> },
          { path: "agents", element: <MyAgentsPage /> },
        ],
      },
      { path: "/checkout", element: <CheckoutPage /> },
      { path: "/checkout/success", element: <CheckoutSuccessPage /> },
      { path: "/track", element: <OrderTrackingPage /> },
      { path: "/track/:id", element: <OrderTrackingPage /> },
      // The feedback board of a receiving instance (feedback module): posts,
      // votes, comments; the admin sets the status under /admin/feedback.
      { path: "/feedback", element: <FeedbackBoardPage /> },
      { path: "/feedback/:id", element: <FeedbackPostPage /> },
      { path: "/blog", element: <BlogArchivePage /> },
      { path: "/blog/category/:slug", element: <BlogCategoryPage /> },
      { path: "/blog/tag/:slug", element: <BlogTagPage /> },
      { path: "/blog/author/:slug", element: <BlogAuthorPage /> },
      { path: "/blog/:slug", element: <BlogPostPage /> },
      // The blog in another declared language (page-translations.md §9):
      // /sv/blog, /sv/blog/<slug>. Each page checks that the prefix IS a
      // declared non-default language and answers 404 otherwise.
      { path: "/:lang/blog", element: <BlogArchivePage /> },
      { path: "/:lang/blog/category/:slug", element: <BlogCategoryPage /> },
      { path: "/:lang/blog/tag/:slug", element: <BlogTagPage /> },
      { path: "/:lang/blog/author/:slug", element: <BlogAuthorPage /> },
      { path: "/:lang/blog/:slug", element: <BlogPostPage /> },
      // A KB article has its own address, like a blog post. The hub block
      // renders answers inline; this is where a link, a chat citation or a
      // search result lands. /kb itself falls back to a page with that slug
      // if the operator built one.
      { path: "/kb", element: <KbLandingPage /> },
      { path: "/kb/:slug", element: <KbArticlePage /> },
      { path: "/jobs", element: <JobsPage /> },
      { path: "/jobs/:slug", element: <JobDetailPage /> },
      // A candidate picks the interview time an invitation proposes (no account: the token is the invitation).
      { path: "/interview/:token", element: <InterviewBookingPage /> },
      { path: "/docs", element: withPageFallback(<DocsLandingPage />) },
      { path: "/docs/:category", element: withPageFallback(<DocsCategoryPage />) },
      { path: "/docs/:category/:slug", element: withPageFallback(<DocsArticlePage />) },
      { path: "/admin", element: <AdminDashboard /> },
      { path: "/admin/analytics", element: <AnalyticsDashboardPage /> },
      { path: "/admin/pages", element: <PagesListPage /> },
      { path: "/admin/pages/new", element: <NewPagePage /> },
      { path: "/admin/pages/trash", element: <PagesListPage /> },
      // Cross-module trash. Lives outside /admin/pages because it is not a
      // pages feature — see src/pages/admin/TrashPage.tsx.
      { path: "/admin/trash", element: <TrashPage /> },
      { path: "/admin/pages/:id", element: <PageEditorPage /> },
      { path: "/admin/blog", element: <BlogPage /> },
      { path: "/admin/blog/new", element: <BlogPostEditorPage /> },
      { path: "/admin/blog/categories", element: <BlogPage /> },
      { path: "/admin/blog/tags", element: <BlogPage /> },
      { path: "/admin/blog/settings", element: <BlogPage /> },
      { path: "/admin/blog/comments", element: <BlogPage /> },
      { path: "/admin/blog/:id", element: <BlogPostEditorPage /> },
      { path: "/admin/media", element: <MediaLibraryPage /> },
      { path: "/admin/users", element: <UsersPage /> },
      { path: "/admin/users/login-activity", element: <LoginActivityPage /> },
      { path: "/admin/security/logins", element: <Navigate to="/admin/users/login-activity" replace /> },
      { path: "/admin/roles", element: <RolePermissionsPage /> },

      { path: "/admin/settings", element: <SiteSettingsPage /> },
      { path: "/admin/profile", element: <ProfilePage /> },
      { path: "/admin/branding", element: <BrandingSettingsPage /> },
      
      { path: "/admin/chat", element: <ChatSettingsPage /> },
      { path: "/admin/flowwork", element: <WorkspaceChatPage /> },
      { path: "/admin/flowwork/sessions", element: <FlowworkSessionsPage /> },

      { path: "/admin/content-api", element: <Navigate to="/admin/developer" replace /> },
      { path: "/admin/developer", element: <DeveloperPage /> },
      { path: "/admin/migration-audit", element: <MigrationAuditPage /> },
      { path: "/admin/system", element: <SystemHubPage /> },
      { path: "/admin/process-coverage", element: <ProcessCoveragePage /> },
      { path: "/admin/ai-usage", element: <AiUsagePage /> },
      { path: "/admin/campaigns", element: <ContentCampaignsPage /> },
      { path: "/admin/quick-start", element: <Navigate to="/admin" replace /> },
      
      { path: "/admin/templates", element: withPageFallback(<TemplateGalleryPage />) },
      { path: "/admin/global-blocks", element: <Navigate to="/admin/pages?tab=header" replace /> },
      { path: "/admin/forms", element: <FormSubmissionsPage /> },
      { path: "/admin/newsletter", element: <NewsletterPage /> },
      { path: "/admin/communications", element: <Navigate to="/admin/flowbox?tab=log" replace /> },
      { path: "/admin/email", element: <EmailPage /> },
      { path: "/admin/flowbox", element: <FlowBoxPage /> },
      { path: "/admin/inbox", element: <Navigate to="/admin/flowbox" replace /> },
      { path: "/admin/routing", element: <Navigate to="/admin/flowbox?tab=routing" replace /> },
      { path: "/admin/leads", element: <LeadsPage /> },
      { path: "/admin/leads/:id", element: <LeadDetailPage /> },
      { path: "/admin/contacts", element: <LeadsPage /> },
      { path: "/admin/contacts/:id", element: <LeadDetailPage /> },
      { path: "/admin/deals", element: <DealsPage /> },
      { path: "/admin/deals/:id", element: <DealDetailPage /> },
      { path: "/admin/activities", element: <ActivitiesPage /> },
      { path: "/admin/companies", element: <CompaniesPage /> },
      { path: "/admin/companies/:id", element: <CompanyDetailPage /> },
      { path: "/admin/products", element: <ProductsPage /> },
      { path: "/admin/products/units", element: <UnitsOfMeasurePage /> },
      { path: "/admin/products/:id", element: <ProductRecordPage /> },
      { path: "/admin/orders", element: <OrdersPage /> },
      { path: "/admin/orders/:id", element: <OrderDetailPage /> },
      { path: "/admin/pipelines", element: <Navigate to="/admin/pipelines/stages" replace /> },
      { path: "/admin/pipelines/stages", element: <PipelineStagesPage /> },
      { path: "/admin/approvals/chains", element: <Navigate to="/admin/approvals?tab=chains" replace /> },
      { path: "/admin/approvals/inbox", element: <Navigate to="/admin/approvals?tab=inbox" replace /> },
      { path: "/admin/customers", element: <CustomersPage /> },
      { path: "/admin/inventory", element: <InventoryPage /> },
      { path: "/admin/vendors", element: <VendorsPage /> },
      { path: "/admin/purchase-orders", element: <PurchaseOrdersPage /> },
      { path: "/admin/manufacturing", element: <ManufacturingPage /> },
      { path: "/admin/sla", element: <SlaMonitorPage /> },
      { path: "/admin/bookings", element: <BookingsPage /> },
      { path: "/admin/bookings/services", element: <BookingsPage /> },
      { path: "/admin/bookings/availability", element: <BookingsPage /> },
      { path: "/admin/bookings/polls", element: <BookingsPage /> },
      { path: "/admin/bookings/:id", element: <BookingDetailPage /> },
      { path: "/admin/modules", element: <ModulesPage /> },
      { path: "/admin/automations", element: <AutomationsPage /> },
      { path: "/admin/visitor-intelligence", element: <VisitorIntelligencePage /> },
      { path: "/admin/integrations", element: <IntegrationsStatusPage /> },
      { path: "/admin/webhooks", element: <Navigate to="/admin/developer" replace /> },
      { path: "/admin/knowledge-base", element: <KnowledgeBaseAdminPage /> },
      { path: "/admin/knowledge-base/gaps", element: <KnowledgeGapsPage /> },
      { path: "/admin/knowledge-base/new", element: <KbArticleEditorPage /> },
      { path: "/admin/knowledge-base/:id", element: <KbArticleEditorPage /> },
      { path: "/admin/flowpilot", element: <CopilotPage /> },
      { path: "/admin/flowpilot/engine", element: <Navigate to="/admin/flowpilot" replace /> },
      { path: "/admin/flowpilot/trace", element: <Navigate to="/admin/flowpilot?tab=log" replace /> },

      { path: "/admin/flowchat", element: <FlowChatPage /> },
      { path: "/admin/flowchat/sessions", element: <FlowChatSessionsPage /> },

      { path: "/admin/smoke-test", element: <Navigate to="/admin/platform-tests" replace /> },
      { path: "/admin/skills", element: <SkillsCatalogPage /> },
      { path: "/admin/skill-hub", element: <Navigate to="/admin/skills" replace /> },
      { path: "/admin/live-support", element: <LiveSupportRedirect /> },
      { path: "/admin/template-export", element: <Navigate to="/admin/templates" replace /> },
      { path: "/admin/developer-tools", element: <Navigate to="/admin/developer" replace /> },
      { path: "/admin/template-live-preview", element: <TemplateLivePreviewPage /> },
      { path: "/admin/webinars", element: <WebinarsPage /> },
      { path: "/admin/webmeet", element: <WebmeetPage /> },
      { path: "/meet/:slug", element: <MeetRoomPage /> },
      { path: "/admin/sales-intelligence", element: <SalesIntelligencePage /> },
      { path: "/admin/consultants", element: <ConsultantProfilesPage /> },
      { path: "/admin/agents", element: <AgentsPage /> },
      { path: "/admin/federation", element: <Navigate to="/admin/agents" replace /> },
      
      { path: "/admin/wiki", element: <WikiPage /> },
      { path: "/admin/wiki/:slug", element: <WikiPage /> },
      { path: "/admin/river", element: <RiverPage /> },
      { path: "/admin/flowtable", element: <FlowtablePage /> },
      { path: "/admin/flowtable/:baseSlug", element: <FlowtablePage /> },
      { path: "/admin/flowtable/:baseSlug/:tableSlug", element: <FlowtablePage /> },
      { path: "/admin/company-insights", element: <CompanyInsightsPage /> },
      { path: "/admin/growth", element: <GrowthDashboardPage /> },
      { path: "/admin/growth/attribution", element: <AttributionReportPage /> },
      { path: "/admin/growth/social", element: <SocialPostsPage /> },
      
      { path: "/admin/tickets", element: <TicketsPage /> },
      { path: "/admin/tickets/:id", element: <TicketDetailPage /> },
      { path: "/admin/feedback", element: <FeedbackPage /> },
      { path: "/admin/reports", element: <ReportsPage /> },
      { path: "/admin/reports/:slug", element: <ReportsPage /> },
      // A report opened as a page of its own: every admin gate, no chrome.
      { path: "/admin/reports/:slug/page", element: <ReportFullPage /> },
      // A wiki picture opened by its path: signed in, then the short-lived URL.
      { path: "/admin/wiki-files/:name", element: <WikiFilePage /> },
      { path: "/admin/wiki-files", element: <Navigate to="/admin/wiki" replace /> },
      { path: "/admin/invoices", element: <InvoicesPage /> },
      { path: "/admin/invoices/:id", element: <InvoiceDetailPage /> },
      { path: "/admin/quotes", element: <QuotesPage /> },
      { path: "/admin/quotes/:id", element: <QuoteDetailPage /> },
      { path: "/admin/quotes/templates", element: <QuoteTemplatesPage /> },
      { path: "/quote/:token", element: <PublicQuotePage /> },
      { path: "/quote/:token/certificate", element: <SignatureCertificatePage /> },
      { path: "/invoice/:token", element: <PublicInvoicePage /> },
      { path: "/sign/document/:token", element: <PublicDocumentSignPage /> },
      { path: "/room/:token", element: <PublicDocumentRoomPage /> },
      { path: "/s/:token", element: <PublicSurveyPage /> },
      { path: "/poll/:token", element: <PublicMeetingPollPage /> },
      { path: "/admin/accounting", element: <AccountingPage /> },
      { path: "/admin/accounting/locale-packs", element: <LocalePacksPage /> },
      { path: "/admin/currencies", element: <CurrenciesPage /> },
      { path: "/admin/fixed-assets", element: <FixedAssetsPage /> },
      { path: "/admin/payroll", element: <PayrollPage /> },
      { path: "/admin/expenses", element: <ExpensesPage /> },
      { path: "/admin/handbook", element: <HandbookPage /> },
      { path: "/admin/docs", element: <DocsAdminPage /> },
      { path: "/admin/customer", element: <Customer360Page /> },
      { path: "/admin/customer/:identifier", element: <Customer360Page /> },
      { path: "/admin/surveys", element: <SurveysPage /> },
      { path: "/admin/field-service", element: <FieldServicePage /> },
      { path: "/admin/field-service/:id", element: <ServiceOrderDetailPage /> },
      { path: "/admin/voice", element: <VoicePage /> },
      { path: "/admin/pos", element: <POSPage /> },
      { path: "/admin/pos/audit", element: <PosAuditPage /> },
      { path: "/admin/timesheets", element: <TimesheetsPage /> },
      { path: "/admin/contracts", element: <ContractsPage /> },
      { path: "/admin/contracts/templates", element: <ContractTemplatesPage /> },
      { path: "/admin/contracts/templates/:id", element: <ContractTemplatesPage /> },
      { path: "/admin/contracts/:id", element: <ContractEditorPage /> },
      { path: "/contract/:token", element: <PublicContractPage /> },
      { path: "/my-booking/:token", element: <PublicBookingPage /> },
      { path: "/contract/:token/certificate", element: <SignatureCertificatePage /> },
      { path: "/admin/hr", element: <HRPage /> },
      { path: "/admin/recruitment", element: <RecruitmentPage /> },
      { path: "/admin/recruitment/candidates/:id", element: <CandidatePage /> },
      { path: "/admin/recruitment/jobs/:id", element: <JobAdminPage /> },
      { path: "/admin/documents", element: <DocumentsPage /> },
      { path: "/admin/documents/rooms", element: <DocumentRoomsPage /> },
      { path: "/admin/documents/:id", element: <DocumentDetailPage /> },
      { path: "/admin/projects", element: <ProjectsPage /> },
      { path: "/admin/projects/:id", element: <ProjectDetailPage /> },
      { path: "/admin/calendar", element: <CalendarPage /> },
      { path: "/admin/subscriptions", element: <SubscriptionsPage /> },
      { path: "/admin/subscriptions/dunning", element: <DunningPage /> },
      { path: "/admin/subscriptions/:id", element: <ServiceDetailPage /> },
      { path: "/admin/approvals", element: <ApprovalsPage /> },
      { path: "/admin/reconciliation", element: <ReconciliationPage /> },
      { path: "/admin/pricelists", element: <PricelistsPage /> },
      { path: "/admin/returns", element: <ReturnsPage /> },
      { path: "/admin/returns/:id", element: <ReturnDetailPage /> },
      { path: "/admin/maintenance", element: <MaintenancePage /> },
      { path: "/admin/shipping", element: <ShippingPage /> },
      { path: "/admin/api-keys", element: <Navigate to="/admin/developer?tab=mcp-keys" replace /> },
      { path: "/admin/autonomy-tests", element: <AutonomyTestSuitePage /> },
      { path: "/admin/platform-tests", element: <PlatformTestsPage /> },
      { path: "/preview/:id", element: <PreviewPage /> },
      { path: "/:slug", element: <PublicPage /> },
      // /en/product — språkprefix på gruppens basslugg. Ligger SIST så varje
      // specifik tvåsegmentsrutt (/blog/:slug, /kb/:slug …) vinner på statiskt
      // segment; PublicPage verifierar att prefixet är ett DEKLARERAT språk
      // och svarar 404 annars, precis som tvåsegmentsokända gjorde förut.
      { path: "/:lang/:slug", element: <PublicPage /> },
    ],
  },
]);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <DateFnsLocaleSync />
    <LocalePackProvider>
      <UiTextProvider>
      <HelmetProvider>
        <SiteThemeProvider>
          <AuthProvider>
            <BrandingProvider>
              <CartProvider>
                <TooltipProvider>
                  <Toaster />
                  <Sonner />
                  <ConfirmHost />
                  <RouterProvider router={router} />
                </TooltipProvider>
              </CartProvider>
            </BrandingProvider>
          </AuthProvider>
        </SiteThemeProvider>
      </HelmetProvider>
      </UiTextProvider>
    </LocalePackProvider>
  </QueryClientProvider>
);

export default App;
