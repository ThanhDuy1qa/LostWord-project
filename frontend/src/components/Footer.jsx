const Footer = () => {
  return (
    <footer className="bg-[#0a0a0c] border-t-2 border-[#c09641]/50 py-8 mt-10 shadow-[0_-5px_15px_rgba(0,0,0,0.5)] relative z-40">
      <div className="max-w-7xl mx-auto px-4 text-center">
        
        {/* Title */}
        <p className="text-[#c09641] text-lg font-bold font-serif mb-2 uppercase tracking-widest drop-shadow-md">
          DuyApi's LostWord Library
        </p>

        {/* Disclaimer & Credits */}
        <div className="text-gray-400 text-[11px] sm:text-xs leading-relaxed max-w-4xl mx-auto space-y-2">
          <p>
            <span className="text-gray-200 font-medium">"DuyApi's LostWord Library"</span> is a strictly non-profit, fan-made derivative project for the mobile game <span className="text-gray-200 font-medium">"Touhou LostWord"</span>.
          </p>
          <p>
            This site is unofficial and not affiliated with, endorsed, or sponsored by the original creators or publishers. All game assets, artwork, character designs, and data belong to their respective owners.
          </p>
          <p className="text-gray-500 pt-1">
            © Team Shanghai Alice &bull; © GOOD SMILE COMPANY, INC. / NextNinja Co., Ltd.
          </p>
        </div>

        {/* Divider */}
        <div className="flex justify-center items-center my-4 space-x-2 text-[#c09641]/40">
          <span>❖</span>
          <div className="h-px w-24 bg-[#c09641]/40"></div>
          <span>❖</span>
        </div>

        {/* Signature */}
        <p className="text-[#e2c784] text-xs font-bold tracking-widest uppercase">
          Developed by DuyApii
        </p>

      </div>
    </footer>
  );
};

export default Footer;