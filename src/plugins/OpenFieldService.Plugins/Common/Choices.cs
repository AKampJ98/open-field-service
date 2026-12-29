namespace OpenFieldService.Plugins.Common
{
    /// <summary>
    /// Choice values. Labels follow Field Service; values come from the publisher's
    /// option-value prefix 58312 (D20, D38). Kept in step with scripts/schema.
    /// </summary>
    public static class Choices
    {
        public const int Prefix = 583120000;

        public static class SystemStatus
        {
            public const int Unscheduled = Prefix;
            public const int Scheduled = Prefix + 1;
            public const int InProgress = Prefix + 2;
            public const int Completed = Prefix + 3;
            public const int Posted = Prefix + 4;
            public const int Canceled = Prefix + 5;
        }

        public static class LineStatus
        {
            public const int Estimated = Prefix;
            public const int Used = Prefix + 1;
        }

        /// <summary>Booking Status · Status (base scheduling meaning).</summary>
        public static class BookingStatusStatus
        {
            public const int Proposed = Prefix;
            public const int Committed = Prefix + 1;
            public const int Canceled = Prefix + 2;
        }

        /// <summary>Booking Status · Field Service Status.</summary>
        public static class FieldServiceStatus
        {
            public const int Scheduled = Prefix;
            public const int InProgress = Prefix + 1;
            public const int Completed = Prefix + 2;
            public const int Canceled = Prefix + 3;
        }

        public static class RequirementStatus
        {
            public const int Active = Prefix;
            public const int Completed = Prefix + 1;
            public const int Canceled = Prefix + 2;
        }

        /// <summary>Booking · Planned By (D52, BL21.8).</summary>
        public static class PlannedBy
        {
            public const int Office = Prefix;
            public const int Technician = Prefix + 1;
            public const int Agreement = Prefix + 2;
        }

        /// <summary>Bookable Resource · Start Location (BL21.11).</summary>
        public static class ResourceLocation
        {
            public const int ResourceAddress = Prefix;
            public const int OrganizationalUnitAddress = Prefix + 1;
            public const int LocationAgnostic = Prefix + 2;
        }

        public static class WorkLocation
        {
            public const int Onsite = Prefix;
            public const int Facility = Prefix + 1;
            public const int LocationAgnostic = Prefix + 2;
        }

        public static class ProductType
        {
            public const int Inventory = Prefix;
            public const int NonInventory = Prefix + 1;
            public const int Service = Prefix + 2;
        }

        /// <summary>Agreement · System Status, shared with Agreement Substatus (D41).</summary>
        public static class AgreementStatus
        {
            public const int Estimate = Prefix;
            public const int Active = Prefix + 1;
            public const int Expired = Prefix + 2;
            public const int Canceled = Prefix + 3;
        }

        /// <summary>Agreement Booking Date · Status (D41).</summary>
        public static class BookingDateStatus
        {
            public const int Active = Prefix;
            public const int Processed = Prefix + 1;
            public const int Canceled = Prefix + 2;
        }

        /// <summary>Invoice status reasons (D35): New is active; Transferred and Canceled are inactive.</summary>
        public static class InvoiceStatusReason
        {
            public const int New = 1;
            public const int Transferred = 2;
            public const int Canceled = Prefix;
        }

        /// <summary>Case · Origin (D53).</summary>
        public static class CaseOrigin
        {
            public const int Phone = Prefix;
            public const int Email = Prefix + 1;
            public const int Web = Prefix + 2;
        }

        /// <summary>
        /// Case status reasons (D53). The first of each state took the platform's value (1 Active, 2 Inactive);
        /// the others came from the prefix in the order they were added.
        /// </summary>
        public static class CaseStatusReason
        {
            public const int InProgress = 1;
            public const int OnHold = Prefix;
            public const int WaitingForDetails = Prefix + 1;
            public const int Researching = Prefix + 2;
            public const int ProblemSolved = 2;
            public const int InformationProvided = Prefix + 3;
            public const int Canceled = Prefix + 4;
        }

        /// <summary>Queue · Reply to Closed Case (D53, BL22.15).</summary>
        public static class ReplyToClosedCase
        {
            public const int KeepOnClosedCase = Prefix;
            public const int ReopenCase = Prefix + 1;
            public const int CreateNewCase = Prefix + 2;
        }

        /// <summary>Bookable Resource · Resource Type (D07, D46): labels in order, values from the prefix.</summary>
        public static class ResourceType
        {
            public const int Generic = Prefix;
            public const int Contact = Prefix + 1;
            public const int User = Prefix + 2;
            public const int Equipment = Prefix + 3;
            public const int Account = Prefix + 4;
            public const int Facility = Prefix + 5;
            public const int Crew = Prefix + 6;
        }

        /// <summary>Bookable Resource Group · Crew Member Type (D46).</summary>
        public static class CrewMemberType
        {
            public const int Leader = Prefix;
            public const int Member = Prefix + 1;
        }

        /// <summary>Inspection Template · Status (D42).</summary>
        public static class InspectionState
        {
            public const int Draft = Prefix;
            public const int Published = Prefix + 1;
        }

        /// <summary>Inspection Response · Inspection Response Status (D42).</summary>
        public static class InspectionResponseStatus
        {
            public const int InProgress = Prefix;
            public const int Submitted = Prefix + 1;
        }

        /// <summary>Inspection Question · Question Type (D42).</summary>
        public static class QuestionType
        {
            public const int Text = Prefix;
            public const int MultilineText = Prefix + 1;
            public const int Number = Prefix + 2;
            public const int Date = Prefix + 3;
            public const int DateAndTime = Prefix + 4;
            public const int Time = Prefix + 5;
            public const int Choice = Prefix + 6;
            public const int MultipleChoice = Prefix + 7;
            public const int DropDown = Prefix + 8;
            public const int FileUpload = Prefix + 9;
        }
    }
}
