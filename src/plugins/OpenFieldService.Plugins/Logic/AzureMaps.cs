using System;
using System.IO;
using System.Net;
using System.Text;

namespace OpenFieldService.Plugins.Logic
{
    /// <summary>Calls to the company's own Azure Maps account: geocoding (BL21.10) and drive times (BL21.19).</summary>
    public static class AzureMaps
    {
        /// <summary>Sends a request and returns the answer's body. An error names only the status: the URL holds the key.</summary>
        public static string Send(string method, string url, string body = null)
        {
            var request = (HttpWebRequest)WebRequest.Create(url);
            request.Method = method;
            request.Timeout = 10000;
            request.ReadWriteTimeout = 10000;
            request.Accept = "application/json, application/geo+json";
            try
            {
                if (body != null)
                {
                    var bytes = Encoding.UTF8.GetBytes(body);
                    request.ContentType = "application/geo+json";
                    request.ContentLength = bytes.Length;
                    using (var stream = request.GetRequestStream()) stream.Write(bytes, 0, bytes.Length);
                }
                using (var response = (HttpWebResponse)request.GetResponse())
                using (var reader = new StreamReader(response.GetResponseStream(), Encoding.UTF8))
                    return reader.ReadToEnd();
            }
            catch (WebException e) when (e.Response is HttpWebResponse r)
            {
                throw new InvalidOperationException("Azure Maps answered " + (int)r.StatusCode + " " + r.StatusDescription);
            }
        }
    }
}
