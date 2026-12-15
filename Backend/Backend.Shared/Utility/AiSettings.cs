namespace Backend.Utility
{
    public class AiSettings
    {
        public const string SectionName = "AI";

        public string ApiKey { get; set; } = string.Empty;
        public string BaseUrl { get; set; } = string.Empty;
        public string Model { get; set; } = string.Empty;
        public string ReasoningEffort { get; set; } = string.Empty;
        public int TimeoutSeconds { get; set; }
        public int MaxOutputTokens { get; set; }
        public int StoryWordCount { get; set; }
        public string StoryPromptTemplate { get; set; } = string.Empty;
    }
}
